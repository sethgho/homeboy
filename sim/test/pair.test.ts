/** What the host of a game for two counts on, for every such cart: the moving bytes are all that changes, a step back leaves no trace, and to look changes nothing. With CART=puck only for that one. */
import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { readCart } from "../client/cart";
import { Game, KEPT, type Seats } from "../client/game";
import { Glass } from "../client/glass";

const folder = join(import.meta.dir, "../../build/carts");
const glassCode = await Bun.file(join(folder, "../glass.wasm")).arrayBuffer();
/** The keys that a game can see. */
const KEYS = [1, 2, 4, 8, 16, 32, 64, 128, 0x400, 0x800, 0x1000, 0x2000];

function player(seed: number): () => number {
  let dice = seed;
  let pad = 0;
  let left = 0;
  const roll = (most: number): number => { dice = (dice * 48271) % 2147483647; return dice % most; };
  return () => {
    if (left-- <= 0) { left = roll(12); pad = (KEYS[roll(4)] ?? 0) | (KEYS[4 + roll(KEYS.length - 4)] ?? 0); }
    return pad;
  };
}

for (const name of readdirSync(folder).filter((file) => file.endsWith(".cart") && [undefined, file.slice(0, -5)].includes(process.env.CART))) {
  const cart = readCart(await Bun.file(join(folder, name)).bytes());
  const load = async (seats: Seats): Promise<Game> => Game.load(cart.code, 4321, new Uint8Array(KEPT), await Glass.load(glassCode), seats);
  const { forTwo, forOne } = await load({ people: 2, side: 0 });
  if (!forTwo) continue;

  test.each(forOne ? [2] as const : [1, 2] as const)(`${name}: %d people, two handhelds, and one of them guesses`, async (people) => {
    const [one, two] = [await load({ people, side: 0 }), await load({ people, side: 1 })];
    const [left, right, wrong] = [player(3), player(4), player(5)];
    expect(one.moving().length).toBeLessThanOrEqual(16384);
    for (let i = 0; i < 1500; i++) {
      const [a, b] = [left(), right()];
      one.frame(a, b);
      const before = two.moving();
      for (let guess = i % 4; guess > 0; guess--) two.frame(a, wrong());
      two.goBack(before);
      two.frame(a, b);
      if (i % 50 === 0) expect(Bun.hash(two.moving())).toBe(Bun.hash(one.moving()));
    }
    expect(two.moving()).toEqual(one.moving());
    expect(one.sound()?.length).toBe(two.sound()?.length ?? 0);
  });
}
