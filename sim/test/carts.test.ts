/** Every cart in the folder starts, draws 600 pictures with buttons going up and down, and goes on from what it kept. */
import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { readCart, titleOf } from "../client/cart";
import { Game, KEPT, MIDDLE, type Sticks } from "../client/game";
import { Glass } from "../client/glass";

const folder = join(import.meta.dir, "../../build/carts");

const glassCode = await Bun.file(join(folder, "../glass.wasm")).arrayBuffer();

for (const name of readdirSync(folder).filter((file) => file.endsWith(".cart"))) {
  test(`${name} runs`, async () => {
    const cart = readCart(await Bun.file(join(folder, name)).bytes());
    expect(`${titleOf(cart).toLowerCase().replaceAll(" ", "")}.cart`).toBe(name);
    const game = await Game.load(cart.code, 12345, new Uint8Array(KEPT), await Glass.load(glassCode));
    let dice = 1;
    let pad = 0;
    let sticks: Sticks = MIDDLE;
    const pictures = new Set<number | bigint>();
    for (let i = 0; i < 600; i++) {
      // The eight buttons, each a part of the time. Not MENU: the cart never gets it.
      if (i % 7 === 0) { dice = (dice * 48271) % 2147483647; pad = dice & 255; const lean = (by: number): number => ((dice >> by) % 201) - 100; sticks = [lean(8), lean(11), lean(14), lean(17)]; }
      game.frame(pad, 0, sticks);
      if (i % 20 === 0) pictures.add(Bun.hash(game.glass.picture));
      game.sound();
    }
    // Of a game that the graphics chip draws there are only the words and bars here. bin/film-check has its pictures, and lens.test.ts looks at one on the page.
    expect(pictures.size).toBeGreaterThan(game.forChip ? 0 : 5);
    const kept = game.keep();
    if (kept !== undefined) expect((await Game.load(cart.code, 1, kept, await Glass.load(glassCode))).keep()).toEqual(kept);
    const store = game.store();
    if (store !== undefined) expect((await Game.load(cart.code, 1, kept ?? new Uint8Array(KEPT), await Glass.load(glassCode), undefined, store)).store()).toEqual(store);
  });
}
