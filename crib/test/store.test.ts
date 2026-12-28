/** What the crib keeps on the disk of its computer. */
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MOST, Store } from "../src/store";

const folder = mkdtempSync(join(tmpdir(), "store-"));
afterAll(() => rmSync(folder, { recursive: true }));

test("a build that is in no list goes away after a day, and all that a handheld can ask for stays", () => {
  const store = new Store(folder);
  const age = (hash: string, days: number): void => { const at = Date.now() / 1000 - days * 86_400; utimesSync(join(folder, "carts", hash), at, at); };
  const [replaced, fresh, now] = [1, 2, 3].map((fill) => store.put("1", "CATCH", new Uint8Array(500).fill(fill)).hash) as [string, string, string];
  const other = store.put("2", "PUCK", new Uint8Array(500).fill(4)).hash;
  const [old, version] = [store.update("1", new Uint8Array(500).fill(5)).hash, store.update("1", new Uint8Array(500).fill(6)).hash];
  for (const hash of [replaced, now, other, old, version]) age(hash, 2);
  store.update("2", new Uint8Array(500).fill(7));
  expect([replaced, old].map((hash) => store.cart(hash))).toEqual([undefined, undefined]);
  for (const hash of [fresh, now, other, version]) expect(store.cart(hash)).toBeDefined();
});

test("the crib, the menu, the host of a game for the chip and bin/deep know the same largest size", () => {
  const number = (file: string, line: RegExp): number => Number(line.exec(readFileSync(join(import.meta.dir, "../..", file), "utf8"))?.[1]);
  expect(number("host/menu/menu.blood", /^const INBOX: u64 = (0x[0-9a-f]+)$/m)).toBe(MOST);
  const pack = number("host/deep/deep.blood", /size > (0x[0-9a-f]+) \{ return none \}/);
  expect(number("bin/deep", /"\$size" -le \$\(\((0x[0-9a-f]+)\)\)/)).toBe(pack);
  // The program, the label and the marks need the rest.
  expect(MOST - pack).toBeGreaterThanOrEqual(1 << 20);
});
