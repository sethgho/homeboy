/** The screen of a simulated handheld. The program that draws is Blood, the same as on the real one. */
import type { z } from "zod";
import { GlassCalls, Program } from "./program";

export const WIDE = 1024;
export const HIGH = 768;
const DOTS = WIDE * HIGH;
const SUMS = 96 * 8;

/** Anything with a memory: the menu and the carts. */
type Owner = Pick<Program<unknown>, "bytes" | "room">;

export class Glass {
  private art = 0;
  private artRoom = 0;
  private behind = 0;
  private image: OffscreenCanvas | undefined;
  /** The four voices of a game for two. The glass makes them at the first ring. */
  private voices = 0;
  private samples = 0;

  private constructor(private readonly program: Program<z.infer<typeof GlassCalls>>, private readonly size: number, private readonly stage: number, private readonly sums: number, private readonly dots: number) {}

  static async load(code: BufferSource): Promise<Glass> {
    const program = await Program.load(code, GlassCalls);
    const size = program.calls.glass_size() >>> 0;
    const glass = new Glass(program, size, program.room(size), program.room(SUMS), program.room(DOTS * 4));
    program.calls.glass_begin(glass.stage);
    return glass;
  }

  /** A stage in the memory of another program, at its begin. */
  room(owner: Owner): number {
    const at = owner.room(this.size);
    owner.bytes(at, this.size).set(this.program.bytes(this.stage, this.size));
    return at;
  }

  /** `stands` is for how many milliseconds the game stands still, or 0. */
  clear(owner: Owner, at: number, stands = 0): void {
    this.program.bytes(this.stage, this.size).set(owner.bytes(at, this.size));
    this.program.calls.glass_clear(this.stage, stands);
    owner.bytes(at, this.size).set(this.program.bytes(this.stage, this.size));
  }

  /** True when the game drew the sign of its pause itself. */
  signed(owner: Owner, at: number): boolean {
    this.program.bytes(this.stage, this.size).set(owner.bytes(at, this.size));
    return this.program.calls.glass_signed(this.stage) === 1;
  }

  /** Keeps a picture for behind the stage. */
  putBehind(picture: Uint8Array): void {
    if (this.behind === 0) this.behind = this.program.room(DOTS * 4);
    this.program.bytes(this.behind, DOTS * 4).set(picture);
    this.program.bytes(this.sums, SUMS).fill(0);
  }

  /** Draws the stage. Returns how many of the 96 bands were not as before. */
  show(owner: Owner, at: number, art: Uint8Array, over = false): number {
    const { program } = this;
    if (art.length > this.artRoom) { this.art = program.room(art.length); this.artRoom = art.length; }
    program.bytes(this.art, art.length).set(art);
    program.bytes(this.stage, this.size).set(owner.bytes(at, this.size));
    const drawn = program.calls.glass_show(this.stage, this.art, art.length, this.sums, SUMS / 8, this.dots, DOTS, this.behind, over ? DOTS : 0);
    if (drawn > 0) this.image = undefined;
    return drawn;
  }

  /** A place for the voices in the memory of a game for two. */
  roomForVoices(owner: Owner): number { return owner.room(this.program.calls.glass_sound_size() >>> 0); }

  /** The sound of one picture of a game for two. `play` gives the voices what to play, at `lent` in the memory of the game. `mix` adds the recordings, to the samples at `made` in the same memory. */
  ring(owner: Owner, lent: number, count: number, play: () => void, made = 0, mix?: () => void): Int16Array<ArrayBuffer> {
    const { program } = this;
    const size = program.calls.glass_sound_size() >>> 0;
    if (this.voices === 0) {
      this.voices = program.room(size);
      this.samples = program.room(count * 2);
      program.calls.glass_sound_new(this.voices);
    }
    owner.bytes(lent, size).set(program.bytes(this.voices, size));
    play();
    program.bytes(this.voices, size).set(owner.bytes(lent, size));
    program.calls.glass_sound_fill(this.voices, this.samples, count);
    if (mix === undefined) return new Int16Array(program.bytes(this.samples, count * 2).slice().buffer);
    owner.bytes(lent, size).set(program.bytes(this.voices, size));
    owner.bytes(made, count * 2).set(program.bytes(this.samples, count * 2));
    mix();
    program.bytes(this.voices, size).set(owner.bytes(lent, size));
    return new Int16Array(owner.bytes(made, count * 2).slice().buffer);
  }

  /** Puts a small picture of 256 by 192 on the glass: each dot is 4 by 4. */
  enlarge(small: Uint8Array<ArrayBuffer>): void {
    const from = new Uint32Array(small.slice().buffer);
    const to = new Uint32Array(DOTS);
    for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) to[y * WIDE + x] = from[(y >> 2) * (WIDE >> 2) + (x >> 2)] ?? 0;
    this.picture.set(new Uint8Array(to.buffer));
    this.image = undefined;
  }

  /** All dots, as red, green, blue and alpha. It is good until the next call. */
  get picture(): Uint8Array<ArrayBuffer> { return this.program.bytes(this.dots, DOTS * 4); }

  /** The picture for a page. */
  get canvas(): OffscreenCanvas {
    if (this.image !== undefined) return this.image;
    const canvas = new OffscreenCanvas(WIDE, HIGH);
    const pen = canvas.getContext("2d");
    if (pen === null) throw new Error("no canvas here");
    pen.putImageData(new ImageData(new Uint8ClampedArray(this.picture.slice().buffer), WIDE, HIGH), 0, 0);
    this.image = canvas;
    return canvas;
  }
}
