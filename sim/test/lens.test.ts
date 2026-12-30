/** The page draws a game of the graphics chip with WebGL 2. The system has no such game of its own, so this looks at the first one of the home that has its pack here. */
import { afterAll, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Glob } from "bun";
import { Room } from "./room";

const ROOT = join(import.meta.dir, "../..");
const PACKS = join(process.env.CHIP ?? join(homedir(), ".local/state/homeboy-chip"), "packs");
const code = (name: string): string => [...new Glob("*.blood").scanSync({ cwd: join(ROOT, "carts", name), absolute: true })].map((file) => readFileSync(file, "utf8")).join("\n");

const games = existsSync(join(ROOT, "carts")) ? [...new Glob("*/deep/pack.sum").scanSync(join(ROOT, "carts"))].sort().map((file) => ({ name: file.split("/")[0] ?? "", sum: readFileSync(join(ROOT, "carts", file), "utf8").trim() })) : [];
const game = games.find(({ name, sum }) => code(name).includes('"cart_scene"') && existsSync(join(ROOT, "build/carts", `${name}.cart`)) && existsSync(join(PACKS, `${name}-${sum}`)));

let room: Room | undefined;
afterAll(() => room?.close());

test.skipIf(game === undefined)("the page draws the scene of a game", async () => {
  const label = await Bun.file(join(ROOT, "build/carts", `${game?.name}.cart`)).bytes();
  const title = new TextDecoder().decode(label.slice(-664, -648)).replaceAll("\0", "");
  room = await Room.open([game?.name ?? ""], 1, title);
  const { page } = room;
  const colors = (): Promise<number> => page.locator("#handheld-1 canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) return 0;
    const dots = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
    return new Set(new Uint32Array(dots?.buffer ?? new ArrayBuffer(0))).size;
  });
  const end = Date.now() + 15_000;
  while ((await room.read(1, "playing")) !== title && Date.now() < end) { await room.press(1, "A"); await room.wait(300); }
  expect(await room.read(1, "playing")).toBe(title);
  // The flat things alone have some hundred colors. A busy computer needs longer for the first picture of the scene.
  while ((await colors()) <= 5000 && Date.now() < end) await room.wait(300);
  await room.shot("lens");
  expect(await colors()).toBeGreaterThan(5000);
  // This line comes after 60 pictures, and a busy computer needs longer for them.
  const cost = page.locator("#handheld-1 .cost");
  while ((await cost.textContent()) === "" && Date.now() < end + 10_000) await room.wait(300);
  expect(await cost.textContent()).toStartWith("A picture takes");
  // The menu comes in front of the scene, and the game goes on behind it.
  await room.press(1, "MENU");
  await room.wait(600);
  await room.shot("lens-menu");
  expect(await colors()).toBeGreaterThan(1000);
}, 40_000);

test.skipIf(!existsSync(join(ROOT, "build/lens.wasm")))("the page has all calls that the engine wants", async () => {
  const wants = WebAssembly.Module.imports(await WebAssembly.compile(readFileSync(join(ROOT, "build/lens.wasm")))).map(({ name }) => name);
  const has = ["gl", "lens"].map((name) => readFileSync(join(ROOT, `sim/client/${name}.ts`), "utf8")).join("\n");
  expect(wants.filter((name) => !has.includes(`${name}:`))).toEqual([]);
});
