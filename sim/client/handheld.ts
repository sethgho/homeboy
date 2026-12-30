/** One simulated handheld. It does what the program on the real one will do: screen, buttons, radio and stored carts. The menu itself is Blood. */
import type { z } from "zod";
import type { Air, Ear } from "./air";
import { Blue } from "./blue";
import { readCart, titleOf, type Cart } from "./cart";
import { Game, KEPT, MIDDLE, SAMPLES } from "./game";
import { Glass, HIGH, WIDE } from "./glass";
import { Lens } from "./lens";
import { Program, ShellCalls } from "./program";
import type { Speaker } from "./speaker";

/** The pictures of the carts, as the menu has them. */
const ART = 482456;
const INBOX = 1 << 20;
const PACKET = 1024;
const PHASES = ["idle", "offering", "giving", "given", "refused", "asked", "taking", "taken", "broken", "lost", "has", "ready", "newer"] as const;
const PLAY = 1;
const KEEP = 2;
const LEAVE = 11;
export const MENU = 256;
export const START = 512;
export const SELECT = 0x10000;
export const SWITCH = 0x400000;
/** What ends a pause: the cross, A, B, X and Y. */
const GO_ON = 255;
/** What a game and the menu get in the pad: the rest is the system's. */
const FOR_GAMES = 0x7fdff & ~MENU;
/** The end of a cart that says what it is. */
const END = 688;

type Shell = { program: Program<z.infer<typeof ShellCalls>>; state: number; size: number; begun: boolean; stage: number; art: number; samples: number; inbox: number; packet: number; title: number; end: number; gives: number; givesRoom: number };
/** Where the graphics chip of a game comes from: the engine, and what the workshop made for the game with this title. */
export type Workshop = { engine: () => Promise<BufferSource>; pack: (title: string) => Promise<Uint8Array> };
type Playing = { game: Game; slot: number };

export class Handheld implements Ear {
  pad = 0;
  sticks = MIDDLE;
  private was = 0;
  /** START made the game stand still, as pkg/brick/pause.blood does it on the handheld. */
  still = false;
  private stillFrom = 0;
  /** The switch at the side has the sound off. */
  quiet = false;
  private said = 0;
  private shell: Shell | undefined;
  private played: Playing | undefined;
  /** What went wrong in the last game, for the page. */
  trouble = "";
  /** The time of a picture of the game in this browser: the mean and the most of the last second, in milliseconds. */
  cost = "";
  private readonly costs: number[] = [];
  private count = 0;
  private readonly shelf: Cart[] = [];
  private readonly heard: Uint8Array<ArrayBuffer>[] = [];
  private glass: Glass | undefined;
  /** The game draws on a glass of its own, so that a new game begins with a clean one. */
  private glassCode: BufferSource | undefined;
  private allowance = 0;
  private loading = false;
  private readonly blue = new Blue();

  constructor(readonly number: number, private readonly pen: CanvasRenderingContext2D, private readonly air: Air, private readonly speaker: Speaker, private readonly workshop: Workshop) { air.join(this); }

  get titles(): string[] { return this.shelf.map(titleOf); }
  get playing(): string | undefined { const cart = this.played && this.shelf[this.played.slot]; return cart && titleOf(cart); }

  get phase(): string { return this.shell === undefined ? "" : PHASES[this.shell.program.calls.shell_phase(this.shell.state)] ?? ""; }

  /** Puts in a new menu. The state goes over when it still has the same size, so that a change in the code does not start the screen again. */
  async setShell(code: BufferSource, glassCode: BufferSource): Promise<void> {
    const glass = await Glass.load(glassCode);
    const program = await Program.load(code, ShellCalls);
    const size = program.calls.shell_size() >>> 0;
    const next: Shell = {
      program, size, state: program.room(size), begun: false, stage: glass.room(program), art: program.room(ART), samples: program.room(SAMPLES * 2), inbox: program.room(INBOX), packet: program.room(PACKET), title: program.room(16), end: program.room(END), gives: 0, givesRoom: 0,
    };
    const old = this.shell;
    if (old !== undefined && old.size === size) {
      program.bytes(next.state, size).set(old.program.bytes(old.state, size));
      program.bytes(next.inbox, INBOX).set(old.program.bytes(old.inbox, INBOX));
    } else {
      program.calls.shell_start(next.state, this.number);
      // The simulated handhelds never get empty: one is on the battery, and the other one charges.
      program.calls.shell_battery(next.state, 70, this.number === 1 ? 0 : 1);
      this.shelf.forEach((cart) => this.tell(next, cart));
    }
    this.shell = next;
    this.glass = glass;
    this.glassCode = glassCode;
  }

  private tell(shell: Shell, cart: Cart): boolean {
    const { program } = shell;
    const at = program.room(cart.file.length);
    program.bytes(shell.title, 16).fill(0).set(new TextEncoder().encode(cart.title));
    program.bytes(at, cart.file.length).set(cart.file);
    return program.calls.shell_add(shell.state, shell.title, 16, at, cart.file.length) === 1;
  }

  put(cart: Cart): void { if (this.shell !== undefined && this.tell(this.shell, cart)) this.shelf.push(cart); }

  /** A new build of a cart that this handheld plays now goes in while the game goes on. */
  async replace(cart: Cart): Promise<void> {
    const old = this.played;
    const played = old && this.shelf[old.slot];
    if (old === undefined || played === undefined || titleOf(played) !== titleOf(cart)) return;
    const game = await this.load(cart);
    game.goOnFrom(old.game);
    old.game.close();
    this.played = { game, slot: old.slot };
  }

  private kept(cart: Cart): string { return `kept-${this.number}-${titleOf(cart)}`; }

  /** As on the handheld, at least five seconds lie between two times that a game asks for. */
  private storeDue = false;
  private storedAt = 0;
  /** The store of a game has a letter for each byte. */
  private stored(cart: Cart): Uint8Array { return Uint8Array.from(localStorage.getItem(`${this.kept(cart)}-store`) ?? "", (letter) => letter.charCodeAt(0)); }

  /** The page keeps the store when the handheld does: at a pause, at the end, and when the game asks. */
  private store({ game, slot }: Playing): void {
    const cart = this.shelf[slot];
    if (cart === undefined) return;
    this.storeDue = false;
    this.storedAt = performance.now();
    // A cart can break here, and a browser has room for some megabytes only.
    try {
      const store = game.store();
      if (store === undefined) return;
      const name = `${this.kept(cart)}-store`;
      if (game.declined) { localStorage.setItem(`${name}-old`, localStorage.getItem(name) ?? ""); game.declined = false; }
      let letters = "";
      for (let at = 0; at < store.length; at += 8192) letters += String.fromCharCode(...store.subarray(at, at + 8192));
      localStorage.setItem(name, letters);
    } catch (error) { this.trouble = `${titleOf(cart)} could not keep its store: ${String(error)}`; }
  }

  private async load(cart: Cart): Promise<Game> {
    if (this.glassCode === undefined) throw new Error("no glass");
    const kept = Uint8Array.from({ length: KEPT }, (_, i) => Number(localStorage.getItem(this.kept(cart))?.split(",")[i] ?? 0));
    const game = await Game.load(cart.code, 1 + Math.floor(Math.random() * 1e9), kept, await Glass.load(this.glassCode), undefined, this.stored(cart));
    if (!game.forChip) return game;
    // Without its chip a game still runs, with its flat things only, and the page says why.
    try {
      const [engine, pack] = await Promise.all([this.workshop.engine(), this.workshop.pack(titleOf(cart))]);
      await game.wear((art, player) => Lens.load(engine, pack, art, player));
    } catch (error) { this.trouble = `Only the flat things of ${titleOf(cart)} are here: ${error instanceof Error ? error.message : String(error)}`; }
    return game;
  }

  private keep({ game, slot }: Playing): void {
    const cart = this.shelf[slot];
    const kept = game.keep();
    if (cart !== undefined && kept !== undefined) try { localStorage.setItem(this.kept(cart), kept.join(",")); } catch (error) { this.trouble = `This page has no room for what ${titleOf(cart)} keeps: ${String(error)}`; }
  }

  /** One picture of the game. A cart that breaks ends, and the menu comes back, as on the handheld. */
  private oneFrame({ game, slot }: Playing, seen: boolean): void {
    try {
      const start = performance.now();
      game.frame(this.pad & FOR_GAMES, 0, this.sticks, seen);
      const both = game.hear();
      const sound = both ?? game.sound();
      this.costs.push(performance.now() - start);
      this.pen.drawImage(game.canvas, 0, 0);
      if (game.wantsToStore()) this.storeDue = true;
      if (this.storeDue && start - this.storedAt >= 5000) this.store({ game, slot });
      if (sound !== undefined && !this.quiet) this.speaker.play(this.number, sound, both !== undefined);
      if (++this.count % 60 !== 0) return;
      this.keep({ game, slot });
      this.cost = `${(this.costs.reduce((a, b) => a + b, 0) / this.costs.length).toFixed(2)} ms, at most ${Math.max(...this.costs).toFixed(2)}`;
      this.costs.length = 0;
    } catch (error) {
      this.trouble = `${this.playing ?? "the game"} broke: ${String(error)}`;
      game.close();
      this.played = undefined;
    }
  }

  /** A game that stands still, with its own sign or with ours. A sign of its own may move. */
  private oneStill({ game }: Playing, now: number, seen: boolean): void {
    if (!seen) return;
    let signed = false;
    try { signed = game.stand(now - this.stillFrom); } catch (error) { this.trouble = `${this.playing ?? "the game"} broke in its pause: ${String(error)}`; }
    this.pen.drawImage(game.canvas, 0, 0);
    if (!signed) this.sign("READY?", 300, "Press A to go on");
  }

  /** A sign of the system in front of a game. On the handheld it is Blood: pkg/brick/signs.blood and pause.blood. */
  private sign(words: string, y: number, more = ""): void {
    const { pen } = this;
    pen.fillStyle = "#101418";
    pen.beginPath(); pen.roundRect(232, y, 560, 120, 28); pen.fill();
    pen.fillStyle = "#f2e8d2";
    pen.textAlign = "center";
    pen.font = "bold 48px sans-serif"; pen.fillText(words, 512, y + 56);
    pen.font = "28px sans-serif"; pen.fillText(more, 512, y + 98);
  }

  /** The game of this picture, or the last one with READY? in front of it. */
  private oneTurn(played: Playing, fresh: number, now: number, seen: boolean): void {
    const went = this.still;
    if ((fresh & START) !== 0) this.still = !this.still; else if ((fresh & GO_ON) !== 0) this.still = false;
    if (this.still && !went) { this.stillFrom = now; this.store(played); }
    // The press that ends the pause is not one for the game.
    if (this.still) this.oneStill(played, now, seen); else if (went) this.pen.drawImage(played.game.canvas, 0, 0); else this.oneFrame(played, seen);
    if (now - this.said < 1200 && this.said !== 0) this.sign(this.quiet ? "Sound off" : "Sound on", 24, "The switch on the right side");
  }

  hear(packet: Uint8Array<ArrayBuffer>): void { this.heard.push(packet); }

  /** `seen` is false when the next frame comes at once, so that nobody would see this one. */
  frame(now: number, seconds: number, seen = true): void {
    const shell = this.shell;
    const glass = this.glass;
    if (shell === undefined || glass === undefined) return;
    this.radio(shell, now, seconds);
    const { calls } = shell.program;
    const fresh = this.pad & ~this.was;
    this.was = this.pad;
    const silent = calls.shell_switch(shell.state, (this.pad & SWITCH) !== 0 ? 1 : 0) === 1;
    if (silent !== this.quiet) { this.quiet = silent; this.said = now; }
    const rests = calls.shell_rests(shell.state) === 1;
    if (this.played !== undefined && (fresh & MENU) !== 0 && rests) {
      shell.program.bytes(shell.title, 16).fill(0).set(new TextEncoder().encode(this.playing ?? ""));
      calls.shell_open(shell.state, now, shell.title, 16);
      glass.putBehind(this.played.game.dots);
    } else if (this.played !== undefined && calls.shell_calls(shell.state, now) === 0 && rests && !this.opensSettings(shell, now, fresh)) {
      // Else there is something to answer, or the panel or the settings are open: the game waits.
      this.oneTurn(this.played, fresh, now, seen);
      return;
    }
    if (!shell.begun) { calls.shell_begin(shell.state, now, shell.stage); shell.begun = true; }
    this.phones(shell, now);
    calls.shell_feel(shell.state, this.pad);
    // While a game loads the menu hears nothing: another A would open a page of the menu, which then stays in front of the game.
    const todo = calls.shell_step(shell.state, now, this.loading ? 0 : this.pad & (FOR_GAMES | MENU)) >>> 0;
    calls.shell_sound(shell.state, shell.samples, SAMPLES);
    if (!this.quiet) this.speaker.play(this.number, new Int16Array(shell.program.bytes(shell.samples, SAMPLES * 2).slice().buffer));
    glass.clear(shell.program, shell.stage);
    calls.shell_show(shell.state, now, shell.stage);
    calls.shell_art(shell.state, shell.art, ART);
    glass.show(shell.program, shell.stage, shell.program.bytes(shell.art, ART), calls.shell_over(shell.state) === 1);
    this.pen.drawImage(glass.canvas, 0, 0);
    const slot = (todo >>> 8) & 255;
    if ((todo & 255) === KEEP) calls.shell_look(shell.state, slot, shell.inbox, calls.shell_slot_size(shell.state, slot));
    if ((todo & 255) === KEEP) this.shelf[slot] = readCart(shell.program.bytes(shell.inbox, INBOX).slice(0, calls.shell_slot_size(shell.state, slot) >>> 0));
    if ((todo & 255) === LEAVE && this.played !== undefined) { this.keep(this.played); this.store(this.played); this.played.game.close(); this.played = undefined; this.cost = ""; }
    if ((todo & 255) === PLAY) void this.play(slot);
  }

  /** SELECT over a game that has no use for it itself. */
  private opensSettings(shell: Shell, now: number, fresh: number): boolean {
    const file = this.played && this.shelf[this.played.slot]?.file;
    if (file === undefined || (fresh & SELECT) === 0) return false;
    shell.program.bytes(shell.end, END).set(file.subarray(-END));
    return shell.program.calls.shell_settings(shell.state, now, shell.end, END) === 1;
  }

  /** Carries between the page "Bluetooth" and its radio, as host/menu/blue.blood. */
  private phones({ program, state, packet }: Shell, now: number): void {
    const asked = program.calls.shell_blue_question(state, packet, 64) >>> 0;
    if (asked > 0) this.blue.ask(now, new TextDecoder().decode(program.bytes(packet, asked)));
    const { on, near, told } = this.blue.look(now, program.calls.shell_blue_wants(state));
    for (const [kind, text] of [on, near, told].entries()) {
      if (text === undefined) continue;
      const bytes = new TextEncoder().encode(text);
      program.bytes(packet, bytes.length).set(bytes);
      program.calls.shell_blue_tell(state, kind, packet, bytes.length);
    }
  }

  private async play(slot: number): Promise<void> {
    const cart = this.shelf[slot];
    if (cart === undefined || this.loading) return;
    this.loading = true;
    try {
      this.trouble = "";
      this.still = false;
      this.played = { game: await this.load(cart), slot };
    } catch (error) { this.trouble = `${titleOf(cart)} does not start: ${String(error)}`; } finally { this.loading = false; }
  }

  private radio(shell: Shell, now: number, seconds: number): void {
    const { program, state } = shell;
    for (const packet of this.heard.splice(0)) {
      program.bytes(shell.packet, packet.length).set(packet);
      program.calls.shell_hear(state, now, shell.packet, packet.length, shell.inbox, INBOX);
    }
    const slot = program.calls.shell_gives(state) >>> 0;
    const cart = this.shelf[slot]?.file ?? new Uint8Array();
    if (cart.length > shell.givesRoom) { shell.gives = program.room(cart.length); shell.givesRoom = cart.length; }
    if (cart.length > 0) program.bytes(shell.gives, cart.length).set(cart);
    // A radio does not save the time when it was quiet: at most a tenth of a second.
    this.allowance = Math.min(this.allowance + seconds * this.air.speed, Math.max(1, this.air.speed / 10));
    while (this.allowance >= 1) {
      const length = program.calls.shell_speak(state, now, shell.gives, cart.length, shell.packet, PACKET) >>> 0;
      if (length === 0) break;
      this.allowance -= 1;
      this.air.carry(this, program.bytes(shell.packet, length).slice());
    }
  }
}
