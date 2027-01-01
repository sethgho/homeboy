/** Loads a Blood program and lends it memory. */
import { z } from "zod";

const Call = z.custom<(...given: number[]) => number>((value) => typeof value === "function");
const Base = z.object({ memory: z.instanceof(WebAssembly.Memory), blood_alloc: Call, __wasm_call_ctors: Call.optional() });

export const ShellCalls = z.object({
  shell_size: Call, shell_look: Call, shell_start: Call, shell_battery: Call, shell_add: Call, shell_slot_size: Call, shell_begin: Call, shell_step: Call, shell_show: Call, shell_art: Call, shell_sound: Call, shell_gives: Call, shell_calls: Call, shell_phase: Call, shell_hear: Call, shell_speak: Call, shell_open: Call, shell_rests: Call, shell_over: Call, shell_feel: Call, shell_switch: Call, shell_settings: Call, shell_blue_wants: Call, shell_blue_question: Call, shell_blue_tell: Call,
});
export const GlassCalls = z.object({ glass_size: Call, glass_begin: Call, glass_clear: Call, glass_signed: Call, glass_show: Call, glass_sound_size: Call, glass_sound_new: Call, glass_sound_fill: Call });
/** What a game for two has in the place of `cart_step`, `cart_show` and `cart_sound`: see "A game for two" in docs/engine.md. */
const PairCalls = z.object({ cart_moving: Call, cart_seats: Call, cart_pair: Call, cart_look: Call, cart_news: Call, cart_ring: Call });
/** A cart has `cart_show` for a stage, `cart_frame` for a small picture, or all of the calls of a game for two. It may leave out all the rest that is optional. */
export const CartCalls = PairCalls.partial().extend({
  cart_size: Call, cart_start: Call, cart_frame: Call.optional(), cart_show: Call.optional(),
  cart_art_size: Call.optional(), cart_art: Call.optional(), cart_begin: Call.optional(), cart_sticks: Call.optional(), cart_aims: Call.optional(), cart_mix: Call.optional(), cart_step: Call.optional(),
  cart_scene: Call.optional(), cart_view: Call.optional(), cart_build: Call.optional(), cart_field: Call.optional(), cart_hear: Call.optional(),
  cart_sound: Call.optional(), cart_load: Call.optional(), cart_keep: Call.optional(),
  cart_store_size: Call.optional(), cart_store_load: Call.optional(), cart_store_keep: Call.optional(), cart_store_now: Call.optional(),
});

/** The calls of a game for two, or nothing when the cart is another kind. */
export function pairOf(calls: z.infer<typeof CartCalls>): z.infer<typeof PairCalls> | undefined { return PairCalls.safeParse(calls).data; }
/** True when a game for two is played by the other calls while one is alone, as host/deep does it. */
export function aloneToo(calls: z.infer<typeof CartCalls>): boolean { return calls.cart_scene !== undefined && calls.cart_step !== undefined; }

export class Program<Calls> {
  private constructor(readonly calls: Calls, private readonly memory: WebAssembly.Memory, private readonly alloc: (...given: number[]) => number) {}

  static async load<Calls>(code: BufferSource, shape: z.ZodType<Calls>): Promise<Program<Calls>> {
    const instance = await WebAssembly.instantiate(await WebAssembly.compile(code), {});
    const base = Base.parse(instance.exports);
    base.__wasm_call_ctors?.();
    return new Program(shape.parse(instance.exports), base.memory, base.blood_alloc);
  }

  /** A place in the program's memory, filled with zeros. */
  room(size: number): number {
    const at = this.alloc(Math.max(size, 16), 16) >>> 0;
    if (at === 0) throw new Error("the program has no memory left");
    this.bytes(at, size).fill(0);
    return at;
  }

  /** Read this again after each call: a program that takes memory makes the old view dead. */
  bytes(at: number, size: number): Uint8Array<ArrayBuffer> {
    const { buffer } = this.memory;
    if (!(buffer instanceof ArrayBuffer)) throw new Error("the program shares its memory");
    return new Uint8Array(buffer, at, size);
  }
}
