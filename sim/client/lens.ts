/** The graphics chip of the simulated handheld: the engine of the real one (pkg/chip, by host/lens), which draws here with WebGL 2. */
import { z } from "zod";
import { callsOf } from "./gl";
import type { CartCalls, Program } from "./program";

const WIDE = 1024;
const HIGH = 768;
/** The jobs of host/lens/lens.blood. CLEAR has above 16 bits for how many milliseconds the game stands still. */
const CLEAR = 1, DRAW = 2, HOUSE = 3, HEAR = 4, FILL = 5, READY_TO_HEAR = 6, GROWS = 7, GROWN = 8;
/** Room for what the endless loop of the engine has in its hands while it waits. */
const WAITING = 16384;
/** What `asyncify_get_state` says while the loop wakes up. */
const WAKES = 2;

const Call = z.custom<(...given: number[]) => number>((value) => typeof value === "function");
const LensCalls = z.object({
  memory: z.instanceof(WebAssembly.Memory), blood_alloc: Call, __wasm_call_ctors: Call.optional(), lens_run: Call,
  asyncify_start_unwind: Call, asyncify_stop_unwind: Call, asyncify_start_rewind: Call, asyncify_stop_rewind: Call, asyncify_get_state: Call,
});

/** A place in the memory of the engine, and the same room in the memory of the game. */
type Place = { at: number; size: number; there: number };
const ROOMS = ["scene", "stage", "hearing", "plan", "faces", "points", "mown", "cells"] as const;
type Room = (typeof ROOMS)[number];

/** The game that the engine draws: its program, its state, where its stage is, from which side it looks, and if it plays as a game for two. */
export type Player = { program: Program<z.infer<typeof CartCalls>>; state: number; stage: number; side: 0 | 1; paired: boolean };

/** True when the graphics chip draws this cart. */
export const isForChip = (calls: z.infer<typeof CartCalls>): boolean => calls.cart_scene !== undefined || calls.cart_view !== undefined;

export class Lens {
  private calls: z.infer<typeof LensCalls> | undefined;
  private waits = 0;
  private job = 0;
  private said = 0;
  private log = "";
  private readonly rooms = new Map<Room, Place>();
  private sound = 0;
  private many = { faces: 0, points: 0 };
  private heard = 0;
  /** How many steps of the rules belong to one picture: 1 or 2. */
  beats = 1;

  private constructor(readonly canvas: OffscreenCanvas, private readonly gl: WebGL2RenderingContext, private readonly player: Player) {}

  /** `pack` is what the workshop made for this game, and `art` its flat drawings. */
  static async load(code: BufferSource, pack: Uint8Array, art: Uint8Array, player: Player): Promise<Lens> {
    const canvas = new OffscreenCanvas(WIDE, HIGH);
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: true, stencil: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    if (gl === null) throw new Error("this browser has no WebGL 2");
    if (gl.getExtension("WEBGL_compressed_texture_astc") === null) throw new Error("this browser cannot read the surfaces of the pack (ASTC)");
    // The wind over a field is a picture of half numbers, and one of the two lets a program draw into it.
    if (gl.getExtension("EXT_color_buffer_half_float") === null && gl.getExtension("EXT_color_buffer_float") === null) console.warn("this browser cannot draw the wind of a field");
    const lens = new Lens(canvas, gl, player);
    try { await lens.begin(code, pack, art); } catch (error) { lens.close(); throw error; }
    return lens;
  }

  private get memory(): ArrayBuffer {
    const buffer = this.calls?.memory.buffer;
    if (!(buffer instanceof ArrayBuffer)) throw new Error("the engine has no memory");
    return buffer;
  }

  private bytes(at: number, size: number): Uint8Array<ArrayBuffer> { return new Uint8Array(this.memory, at >>> 0, size); }

  private async begin(code: BufferSource, pack: Uint8Array, art: Uint8Array): Promise<void> {
    const room = (name: Room, at = 0, size = 0): void => { this.rooms.set(name, { at: at >>> 0, size, there: name === "stage" ? this.player.stage : this.player.program.room(size) }); };
    const page = {
      lens_say: (at: number, size: number): void => { this.log += new TextDecoder().decode(this.bytes(at, size)); },
      lens_pack_size: (): number => pack.length,
      lens_art_size: (): number => art.length,
      lens_pack: (at: number, size: number): void => { this.bytes(at, size).set(pack.subarray(0, size)); },
      lens_art: (at: number, size: number): void => { this.bytes(at, size).set(art.subarray(0, size)); },
      lens_rooms: (scene: number, sceneSize: number, stage: number, stageSize: number, hearing: number, hearingSize: number): void => { room("scene", scene, sceneSize); room("stage", stage, stageSize); room("hearing", hearing, hearingSize); },
      lens_yard: (plan: number, planSize: number, faces: number, faceSize: number, manyFaces: number, points: number, pointSize: number, manyPoints: number): void => {
        room("plan", plan, planSize); room("faces", faces, faceSize * manyFaces); room("points", points, pointSize * manyPoints);
        this.many = { faces: manyFaces, points: manyPoints };
      },
      lens_field: (mown: number, mownSize: number, cells: number, cellsSize: number): void => { room("mown", mown, mownSize); room("cells", cells, cellsSize); },
      lens_sound: (at: number): void => { this.sound = at >>> 0; },
      lens_next: (said: number): number => this.next(said),
    };
    const instance = await WebAssembly.instantiate(await WebAssembly.compile(code), { env: { ...callsOf(this.gl, () => this.memory), ...page } });
    this.calls = LensCalls.parse(instance.exports);
    this.calls.__wasm_call_ctors?.();
    this.waits = this.calls.blood_alloc(WAITING, 16) >>> 0;
    new Int32Array(this.memory, this.waits, 2).set([this.waits + 8, this.waits + WAITING]);
    this.wake();
    if (this.rooms.size !== ROOMS.length) throw new Error(this.log.trim() || "the engine does not take this pack");
  }

  /** The loop of the engine wants its next job. It goes to sleep here, and wakes up with one. */
  private next(said: number): number {
    const { calls } = this;
    if (calls === undefined) return 0;
    if (calls.asyncify_get_state() === WAKES) { calls.asyncify_stop_rewind(); return this.job; }
    this.said = said >>> 0;
    calls.asyncify_start_unwind(this.waits);
    return 0;
  }

  /** Runs the engine until it sleeps. */
  private wake(): void { this.calls?.lens_run(); this.calls?.asyncify_stop_unwind(); }

  private do(job: number): number {
    this.job = job;
    this.calls?.asyncify_start_rewind(this.waits);
    this.wake();
    return this.said;
  }

  /** Copies a room to the game, or from it. */
  private carry(name: Room, way: "there" | "here"): number {
    const place = this.rooms.get(name);
    if (place === undefined) throw new Error(`the engine has no ${name}`);
    const [here, there] = [this.bytes(place.at, place.size), this.player.program.bytes(place.there, place.size)];
    if (way === "there") there.set(here); else here.set(there);
    return place.there;
  }

  /** Copies the cells of a field that the game changed. A large field has 8 MB, so all of it goes only when all of it is new. */
  private carryCells(wide: number, deep: number): void {
    const [cells, mown] = [this.rooms.get("cells"), this.rooms.get("mown")];
    if (cells === undefined || mown === undefined) throw new Error("the engine has no field");
    const [here, there] = [this.bytes(cells.at, cells.size), this.player.program.bytes(cells.there, cells.size)];
    // `Mown` of pkg/scene/day.blood: if all is new, how many parts, and four numbers for each.
    const [all = 0, many = 0, ...parts] = new Uint32Array(this.memory, mown.at, mown.size / 4);
    if ((all & 0xff) !== 0) { here.set(there.subarray(0, wide * deep * 2)); return; }
    for (let i = 0; i < Math.min(many, parts.length / 4); i++) {
      const [x = 0, z = 0, across = 0, along = 0] = parts.slice(i * 4, i * 4 + 4);
      for (let row = z; row < Math.min(z + along, deep); row++) {
        const [from, to] = [(row * wide + Math.min(x, wide)) * 2, (row * wide + Math.min(x + across, wide)) * 2];
        here.set(there.subarray(from, to), from);
      }
    }
  }

  /** Draws the game as it is now, with its stage in front. `stands` is for how many milliseconds it stands still, or 0. */
  draw(stands = 0): void {
    const { state, side, paired, program: { calls } } = this.player;
    this.do(CLEAR | (Math.min(stands, 0xffff) << 16));
    const scene = this.carry("scene", "there");
    if (paired && calls.cart_view !== undefined) calls.cart_view(state, side, scene); else calls.cart_scene?.(state, scene);
    this.carry("scene", "here");
    this.carry("stage", "here");
    const field = calls.cart_field === undefined ? 0 : this.do(GROWS);
    if (calls.cart_field !== undefined && field !== 0) {
      const place = this.rooms.get("cells");
      calls.cart_field(state, this.carry("mown", "there"), place?.there ?? 0, (place?.size ?? 0) / 2);
      this.carry("mown", "here");
      this.carryCells(field >>> 16, field & 0xffff);
      this.do(GROWN);
    }
    let said = this.do(DRAW);
    if (said === 1) {
      calls.cart_build?.(state, this.carry("plan", "there"), this.carry("faces", "there"), this.many.faces, this.carry("points", "there"), this.many.points);
      for (const name of ["plan", "faces", "points"] as const) this.carry(name, "here");
      if (this.do(HOUSE) !== 1) throw new Error("the plan of the house is not right");
      said = this.do(DRAW);
    }
    this.beats = Math.max(said >> 8, 1);
  }

  /** What one hears of a game that says it with `cart_hear`: so many frames in two channels, 48000 in a second. Nothing for other games. */
  hear(news: number, frames: number): Int16Array<ArrayBuffer> | undefined {
    const { state, side, program: { calls } } = this.player;
    if (calls.cart_hear === undefined) return undefined;
    this.do(READY_TO_HEAR);
    calls.cart_hear(state, side, this.carry("hearing", "there"), ++this.heard, news);
    this.carry("hearing", "here");
    this.do(HEAR);
    this.do(FILL | (frames << 16));
    return new Int16Array(this.bytes(this.sound, frames * 4).slice().buffer);
  }

  /** All dots, line by line from the top, as red, green, blue and alpha. */
  get picture(): Uint8Array<ArrayBuffer> {
    const { gl } = this;
    const [from, to] = [new Uint8Array(WIDE * HIGH * 4), new Uint8Array(WIDE * HIGH * 4)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, WIDE, HIGH, gl.RGBA, gl.UNSIGNED_BYTE, from);
    for (let y = 0; y < HIGH; y++) to.set(from.subarray(y * WIDE * 4, (y + 1) * WIDE * 4), (HIGH - 1 - y) * WIDE * 4);
    return to;
  }

  /** What the browser did not like since the last question: 0 is nothing. */
  get error(): number { return this.gl.getError(); }

  /** Gives the chip back. A browser has room for some 16 at one time. */
  close(): void { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
