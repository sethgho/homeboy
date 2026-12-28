/** A recording of a game for two: the glass makes the voices, and the game adds its recording to them in its own memory. */
import { expect, test } from "bun:test";
import { join } from "node:path";
import { Glass } from "../client/glass";

const code = await Bun.file(join(import.meta.dir, "../../build/glass.wasm")).arrayBuffer();
const COUNT = 400;

test("what the game adds to the voices is in the sound", async () => {
  const glass = await Glass.load(code);
  const memory = new Uint8Array(65536);
  let used = 0;
  const owner = {
    bytes: (at: number, size: number): Uint8Array<ArrayBuffer> => memory.subarray(at, at + size),
    room: (size: number): number => { const at = used; used += (size + 15) & ~15; return at; },
  };
  const voices = glass.roomForVoices(owner);
  const made = owner.room(COUNT * 2);
  const quiet = (): void => {};
  expect(Math.max(...glass.ring(owner, voices, COUNT, quiet))).toBe(0);
  const sound = glass.ring(owner, voices, COUNT, quiet, made, () => { new Int16Array(memory.buffer, made, COUNT).forEach((was, i, all) => { all[i] = was + i; }); });
  expect([...sound]).toEqual(Array.from({ length: COUNT }, (_, i) => i));
});
