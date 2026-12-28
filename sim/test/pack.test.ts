/** `bin/pack` with a pin: a figure stands on one line in all its poses. The cart is in a folder of its own. */
import { expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "pack-"));
const art = join(root, "carts/man/art");
mkdirSync(join(root, "bin"));
mkdirSync(art, { recursive: true });
cpSync(join(import.meta.dir, "../../bin/pack"), join(root, "bin/pack"));

// Three poses in frames of 100 dots, with the line at 90: he stands, he is low with an arm to the right, and he jumps.
const DRAW = `
import sys
from PIL import Image
row = Image.new("RGBA", (300, 100))
for box in [(40, 10, 60, 90), (140, 50, 160, 90), (160, 60, 190, 70), (240, 0, 260, 60)]:
    row.paste((200, 60, 20, 255), box)
row.save(sys.argv[1])`;

type Box = { left: number; right: number; top: number; bottom: number };

function pack(pin: string, size = 50): { code: number; said: string; boxes: Box[]; feet: number | undefined; scale: number | undefined } {
  writeFileSync(join(art, "art.toml"), `[[drawings]]\nname = "MAN"\nfile = "man.png"\nframes = 3\nsize = [${size}, ${size}]\ncolors = 2\n${pin}`);
  const run = Bun.spawnSync(["python3", join(root, "bin/pack"), "man"]);
  if (run.exitCode !== 0) return { code: run.exitCode ?? -1, said: run.stderr.toString(), boxes: [], feet: undefined, scale: undefined };
  const made = readFileSync(join(root, "carts/man/art.blood"), "utf8");
  const dots = /MAN_DOTS: .*= \[(.*)\]/.exec(made)?.[1]?.split(", ").map(Number) ?? [];
  expect(dots.length).toBe(3 * 50 * 50);
  const boxes = [0, 1, 2].map((frame) => {
    const solid = dots.slice(frame * 2500, (frame + 1) * 2500).flatMap((dot, i) => (dot === 0 ? [] : [[i % 50, Math.floor(i / 50)] as const]));
    const [xs, ys] = [solid.map(([x]) => x), solid.map(([, y]) => y)];
    return { left: Math.min(...xs), right: Math.max(...xs) + 1, top: Math.min(...ys), bottom: Math.max(...ys) + 1 };
  });
  const feet = /MAN_FEET: f32 = (.*)/.exec(made)?.[1];
  const scale = /MAN_SCALE: f32 = (.*)/.exec(made)?.[1];
  return { code: 0, said: "", boxes, feet: feet === undefined ? undefined : Number(feet), scale: scale === undefined ? undefined : Number(scale) };
}

test("a pin keeps each pose where the row has it", () => {
  expect(Bun.spawnSync(["python3", "-c", DRAW, join(art, "man.png")]).exitCode).toBe(0);
  const { boxes, feet } = pack(`pin = "feet"\n`);
  const [stands, low, jumps] = boxes;
  // The poses that stand have the same lowest dot, and it is the line that art.blood names.
  expect(stands?.bottom).toBe(low?.bottom);
  expect(Math.abs((feet ?? 0) + 25 - (stands?.bottom ?? 0))).toBeLessThanOrEqual(1);
  expect(jumps?.bottom).toBeLessThan((stands?.bottom ?? 0) - 10);
  // The arm does not push the body to the side.
  expect(low?.left).toBe(stands?.left);
  expect(low?.right).toBeGreaterThan(stands?.right ?? 50);
  // Nothing is cut off, and the middle of the feet is the middle of the box.
  expect(jumps?.top).toBeGreaterThanOrEqual(0);
  expect((stands?.left ?? 0) + (stands?.right ?? 0)).toBe(50);
});

test("art.blood says how large a dot is in the file, so two rows can have one height", () => {
  const { boxes, scale } = pack(`pin = "feet"\n`);
  // He is 80 dots high in the file.
  expect(Math.abs(((boxes[0]?.bottom ?? 0) - (boxes[0]?.top ?? 0)) * (scale ?? 0) - 80)).toBeLessThanOrEqual(2 * (scale ?? 0));
});

test("more art than the compiler takes gets a plain word", () => {
  const { code, said } = pack(`pin = "feet"\n`, 1200);
  expect(code).toBe(1);
  expect(said).toContain("4320000 dots, and 4194304 is the most");
});

test("without a pin each pose is in the middle of its box, and there is no line", () => {
  const { boxes, feet } = pack("");
  expect(feet).toBeUndefined();
  for (const box of boxes) expect(Math.abs(box.left + box.right - 50)).toBeLessThanOrEqual(1);
});

test("a pin with another name is refused", () => {
  const { code, said } = pack(`pin = "head"\n`);
  expect(code).toBe(1);
  expect(said).toContain("pin");
  rmSync(root, { recursive: true });
});
