/** One running cart, with no page: the handheld and the checks use it. */
import type { z } from "zod";
import { Glass } from "./glass";
import { isForChip, type Lens, type Player } from "./lens";
import { aloneToo, CartCalls, pairOf, Program } from "./program";

const SMALL = 256 * 192;
export const KEPT = 64;
/** The largest store of a game: MOST_STORE in host/deep/store.blood. */
const MOST_STORE = 0x100000;
/** On the handheld this number moves a little around 400, because the sound has its own clock. */
export const SAMPLES = 400;
/** The same time in frames of the new sound. */
const FRAMES = SAMPLES * 2;

/** The right stick in the pad, as `with_aim` in pkg/pixels does it for a game for two. */
export function withAim(pad: number, [, , right, below]: Sticks): number {
  const seventh = (lean: number): number => (Math.floor(((lean + 100) * 7 + 50) / 100) - 7) & 15;
  return (pad | (seventh(right) << 23) | (seventh(below) << 27)) >>> 0;
}

/** How far the two sticks lean, from -100 to 100: the left one to the right and down, then the right one. */
export type Sticks = readonly [number, number, number, number];
export const MIDDLE: Sticks = [0, 0, 0, 0];

/** Who plays a game for two: how many people, and from which side this glass looks, 0 or 1. */
export type Seats = { people: 1 | 2; side: 0 | 1 };
const ALONE: Seats = { people: 1, side: 0 };

type Places = {
  state: number; samples: number; kept: number; store: number;
  /** The stage of a cart that has one, and the small picture of the others. */
  stage: number; dots: number;
  /** The voices of a game for two. */
  voices: number;
};

export class Game {
  private picture = 0;
  private readonly pair: ReturnType<typeof pairOf>;
  private lens: Lens | undefined;
  /** What happened in the last step, for the sound. */
  private news = 0;
  /** The last answer of `cart_store_now`, and the size of the store: 0 when the game has none. */
  private stored = 0;
  private storeSize = 0;
  /** The game did not take the store that it got. The page keeps that one under another name. */
  declined = false;

  private constructor(private readonly program: Program<z.infer<typeof CartCalls>>, readonly glass: Glass, readonly size: number, private readonly at: Places, private readonly art: Uint8Array, private readonly seats: Seats) {
    this.pair = seats.people === 1 && aloneToo(program.calls) ? undefined : pairOf(program.calls);
  }

  static async load(code: BufferSource, dice: number, kept: Uint8Array, glass: Glass, seats = ALONE, store: Uint8Array = new Uint8Array()): Promise<Game> {
    const program = await Program.load(code, CartCalls);
    const { calls } = program;
    const pair = seats.people === 1 && aloneToo(calls) ? undefined : pairOf(calls);
    const size = calls.cart_size() >>> 0;
    const artSize = (calls.cart_art_size?.() ?? 0) >>> 0;
    const artAt = program.room(artSize);
    calls.cart_art?.(artAt, artSize);
    const art = program.bytes(artAt, artSize).slice();
    const staged = calls.cart_show !== undefined || pair !== undefined || isForChip(calls);
    const at: Places = { state: program.room(size), samples: program.room(SAMPLES * 2), kept: program.room(KEPT), store: 0, stage: staged ? glass.room(program) : 0, dots: staged ? 0 : program.room(SMALL * 4), voices: pair === undefined ? 0 : glass.roomForVoices(program) };
    const game = new Game(program, glass, size, at, art, seats);
    calls.cart_start(at.state, dice);
    pair?.cart_seats(at.state, seats.people);
    if (pair === undefined || seats.people === 1) {
      program.bytes(at.kept, KEPT).set(kept.subarray(0, KEPT));
      calls.cart_load?.(at.state, at.kept, KEPT);
    }
    try { game.openStore(store); } catch {
      // As on the handheld: the game begins again without its store, and what is kept stays for a version that can read it.
      game.storeSize = 0;
      program.bytes(at.state, size).fill(0);
      calls.cart_start(at.state, dice);
      calls.cart_load?.(at.state, at.kept, KEPT);
    }
    if (staged) calls.cart_begin?.(at.state, at.stage);
    return game;
  }

  /** True when the graphics chip draws this game. Without a lens only its flat things are there. */
  get forChip(): boolean { return isForChip(this.program.calls); }

  /** Gives the game its graphics chip. */
  async wear(make: (art: Uint8Array, player: Player) => Promise<Lens>): Promise<void> {
    const { state, stage } = this.at;
    this.lens = await make(this.art, { program: this.program, state, stage, side: this.seats.side, paired: this.pair !== undefined });
  }

  /** The picture for a page. */
  get canvas(): OffscreenCanvas { return this.lens?.canvas ?? this.glass.canvas; }
  /** All its dots. */
  get dots(): Uint8Array<ArrayBuffer> { return this.lens?.picture ?? this.glass.picture; }

  close(): void { this.lens?.close(); this.lens = undefined; }

  /** True when a game for two is another kind of game for one who is alone. */
  get forOne(): boolean { return this.forTwo && aloneToo(this.program.calls); }

  /** True when the cart is a game for two. */
  get forTwo(): boolean { return pairOf(this.program.calls) !== undefined; }

  /** One step of the game and its picture. `other` is the pad of the second player in a game for two. With `seen` false the graphics chip draws nothing, because the next step comes at once. */
  frame(pad: number, other = 0, sticks = MIDDLE, seen = true): void {
    const { calls } = this.program;
    const { state, dots } = this.at;
    this.picture += 1;
    if (calls.cart_frame !== undefined) {
      calls.cart_frame(state, pad, dots, SMALL);
      this.glass.enlarge(this.program.bytes(dots, SMALL * 4));
      return;
    }
    if (this.pair === undefined) {
      calls.cart_sticks?.(state, ...sticks);
      calls.cart_step?.(state, pad);
    } else this.pair.cart_pair(state, calls.cart_aims?.() ? withAim(pad, sticks) : pad, other);
    this.news = calls.cart_news?.(state) ?? 0;
    // A game with 30 pictures in a second has two steps for each.
    if (this.lens !== undefined && (!seen || this.picture % this.lens.beats !== 0)) return;
    this.show(0);
  }

  /** The picture of a game that stands still for so many milliseconds. True when it has a sign of its own for that. */
  stand(ms: number): boolean {
    if (this.program.calls.cart_frame !== undefined) return false;
    this.show(Math.max(Math.floor(ms), 1));
    return this.glass.signed(this.program, this.at.stage);
  }

  private show(stands: number): void {
    const { calls } = this.program;
    const { state, stage } = this.at;
    this.glass.clear(this.program, stage, stands);
    if (this.pair === undefined) calls.cart_show?.(state, stage); else this.pair.cart_look(state, this.seats.side, stage);
    if (this.lens !== undefined) this.lens.draw(stands); else this.glass.show(this.program, stage, this.art);
  }

  /** The part of the state of a game for two that changes, as it is now. */
  moving(): Uint8Array<ArrayBuffer> { return this.program.bytes(this.at.state, (this.pair?.cart_moving() ?? 0) >>> 0).slice(); }

  /** Goes back to what `moving` gave. */
  goBack(moving: Uint8Array): void { this.program.bytes(this.at.state, moving.length).set(moving); }

  /** The sound of a game that says what it hears, in two channels, 48000 frames in a second. The other games have `sound`. */
  hear(): Int16Array<ArrayBuffer> | undefined { return this.lens?.hear(this.news, FRAMES); }

  sound(): Int16Array<ArrayBuffer> | undefined {
    const { calls } = this.program;
    const { state, samples, voices } = this.at;
    if (this.pair !== undefined) {
      const { cart_news, cart_ring } = this.pair;
      const { cart_mix } = calls;
      return this.glass.ring(this.program, voices, SAMPLES, () => cart_ring(voices, this.picture, cart_news(state)), samples, cart_mix && (() => cart_mix(voices, samples, SAMPLES)));
    }
    if (calls.cart_sound === undefined) return undefined;
    calls.cart_sound(state, samples, SAMPLES);
    return new Int16Array(this.program.bytes(samples, SAMPLES * 2).slice().buffer);
  }

  keep(): Uint8Array<ArrayBuffer> | undefined {
    const { cart_keep } = this.program.calls;
    if (cart_keep === undefined || this.seats.people === 2) return undefined;
    this.program.bytes(this.at.kept, KEPT).fill(0);
    cart_keep(this.at.state, this.at.kept, KEPT);
    return this.program.bytes(this.at.kept, KEPT).slice();
  }

  /** Only a game of the graphics chip for one player has a store, as on the handheld. */
  private openStore(store: Uint8Array): void {
    const { calls } = this.program;
    const size = (calls.cart_store_size?.() ?? 0) >>> 0;
    if (size === 0 || size > MOST_STORE || !this.forChip || this.pair !== undefined) return;
    this.storeSize = size;
    // An older or a newer version of the game kept another size.
    this.at.store = this.program.room(Math.max(size, store.length));
    if (store.length > 0) {
      this.program.bytes(this.at.store, store.length).set(store);
      if (calls.cart_store_load?.(this.at.state, this.at.store, store.length) === 0) this.declined = true;
    }
    this.stored = calls.cart_store_now?.(this.at.state) ?? 0;
  }

  /** True one time after the game asked for its store to be kept. */
  wantsToStore(): boolean {
    if (this.storeSize === 0) return false;
    const now = this.program.calls.cart_store_now?.(this.at.state) ?? 0;
    const asked = now !== this.stored;
    this.stored = now;
    return asked;
  }

  /** What the game keeps beside its 64 bytes. */
  store(): Uint8Array<ArrayBuffer> | undefined {
    if (this.storeSize === 0) return undefined;
    this.program.bytes(this.at.store, this.storeSize).fill(0);
    this.program.calls.cart_store_keep?.(this.at.state, this.at.store, this.storeSize);
    return this.program.bytes(this.at.store, this.storeSize).slice();
  }

  /** Goes on where an older build of the same cart was, when the state still has the same size. */
  goOnFrom(old: Game): void {
    if (old.size === this.size) this.program.bytes(this.at.state, this.size).set(old.program.bytes(old.at.state, old.size));
  }
}
