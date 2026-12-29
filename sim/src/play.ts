/** Plays a cart with no page and no clock: see bin/play. */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { readCart } from "../client/cart";
import { Game, KEPT, MIDDLE, type Seats, type Sticks } from "../client/game";
import { Glass, HIGH, WIDE } from "../client/glass";

const root = join(import.meta.dir, "../..");
/** The bits of a pad, as in pkg/pixels/pixels.blood. MENU and START are the system's. */
const BUTTONS = new Map(Object.entries({ UP: 1, DOWN: 2, LEFT: 4, RIGHT: 8, A: 16, B: 32, X: 64, Y: 128, L1: 0x400, R1: 0x800, L2: 0x1000, R2: 0x2000, L3: 0x4000, R3: 0x8000, SELECT: 0x10000 }));
const PICTURES_IN_A_SECOND = 60;
const TAP = 80;

function png(picture: Uint8Array): Uint8Array {
  const rows = Buffer.alloc((WIDE * 4 + 1) * HIGH);
  for (let y = 0; y < HIGH; y++) rows.set(picture.subarray(y * WIDE * 4, (y + 1) * WIDE * 4), y * (WIDE * 4 + 1) + 1);
  const part = (name: string, body: Uint8Array): Buffer => {
    const named = Buffer.concat([Buffer.from(name), body]);
    const done = Buffer.alloc(named.length + 8);
    done.writeUInt32BE(body.length);
    done.set(named, 4);
    done.writeUInt32BE(Bun.hash.crc32(named), named.length + 4);
    return done;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(WIDE);
  head.writeUInt32BE(HIGH, 4);
  head.set([8, 6], 8);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), part("IHDR", head), part("IDAT", deflateSync(rows)), part("IEND", new Uint8Array())]);
}

function fail(why: string): never {
  console.error(why);
  process.exit(2);
}

/** A step is a word and maybe a number or a name after a colon. */
type Step = { word: string; rest: string };
const steps = process.argv.slice(3).map((text): Step => {
  const colon = text.indexOf(":");
  return colon < 0 ? { word: text, rest: "" } : { word: text.slice(0, colon), rest: text.slice(colon + 1) };
});
const name = process.argv[2] ?? fail("usage: bin/play CART [step ...]");

function number(step: Step, otherwise: number): number {
  const value = step.rest === "" ? otherwise : Number(step.rest);
  return Number.isInteger(value) && value >= 0 ? value : fail(`not a number: ${step.word}:${step.rest}`);
}

/** The buttons of one player, as `LEFT+A`. No word is no button. */
const pad = (word: string): number => (word === "" ? [] : word.split("+")).reduce((all, button) => all | (BUTTONS.get(button) ?? fail(`not a step: ${word}`)), 0);

/** The pads of both players. The first one is before the slash. */
function pads(word: string): [number, number] {
  const [one = "", two = "", ...more] = word.split("/");
  return more.length > 0 ? fail(`not a step: ${word}`) : [pad(one), pad(two)];
}

/** `80,0,-30,0`: the left stick and then the right one. */
function leans(word: string): Sticks {
  const [a, b, c, d, ...more] = word.split(",").map(Number);
  const good = (at: number | undefined): at is number => at !== undefined && Number.isInteger(at) && Math.abs(at) <= 100;
  return good(a) && good(b) && good(c) && good(d) && more.length === 0 ? [a, b, c, d] : fail(`not four numbers from -100 to 100: sticks:${word}`);
}

/** `people:2` and `side:2` count from the start, wherever they stand. */
function choice(word: string): 1 | 2 {
  const found = steps.find((step) => step.word === word)?.rest ?? "1";
  return found === "1" ? 1 : found === "2" ? 2 : fail(`${word} is 1 or 2`);
}

const file = Bun.file(join(root, "build/carts", `${name}.cart`));
if (!(await file.exists())) fail(`no cart ${name}: run bin/build ${name}`);
const { code, title } = readCart(await file.bytes());
const seed = steps.find((step) => step.word === "dice");
const glassCode = await Bun.file(join(root, "build/glass.wasm")).arrayBuffer();
const seats: Seats = { people: choice("people"), side: choice("side") === 1 ? 0 : 1 };
/** Other work on this computer makes a picture look slow. The same steps give the same pictures each time, so `cost` plays them three times and takes the fastest time of each picture. */
const ROUNDS = steps.some((step) => step.word === "cost") ? 3 : 1;
const fastest: number[] = [];

/** Plays all steps from the start. Only the last round says something and keeps pictures. */
async function play(last: boolean): Promise<void> {
  const say = (words: string): void => { if (last) console.log(words); };
  const glass = await Glass.load(glassCode);
  let game = await Game.load(code, seed === undefined ? 12345 : number(seed, 0), new Uint8Array(KEPT), glass, seats);
  game.frame(0);
  let sticks = MIDDLE;
  let picture = 0;
  let from = 0;

  function run(ms: number, buttons: number, other: number): void {
    for (let left = Math.max(1, Math.round((ms * PICTURES_IN_A_SECOND) / 1000)); left > 0; left--) {
      const began = performance.now();
      game.frame(buttons, other, sticks);
      fastest[picture] = Math.min(performance.now() - began, fastest[picture] ?? Infinity);
      picture += 1;
      game.sound();
    }
  }

  for (const step of steps) {
    switch (step.word) {
      case "dice": case "people": case "side": break;
      case "sticks": sticks = leans(step.rest); break;
      case "wait": run(number(step, 0), 0, 0); break;
      case "shot": {
        if (!/^[\w-]+$/.test(step.rest)) fail(`not a name: ${step.rest}`);
        if (!last) break;
        await mkdir(join(root, "shots"), { recursive: true });
        await Bun.write(join(root, "shots", `${step.rest}.png`), png(glass.picture));
        say(`shots/${step.rest}.png`);
        break;
      }
      case "kept": {
        const kept = game.keep();
        say(kept === undefined ? "keeps nothing" : `kept ${[...new Uint32Array(kept.buffer)].join(" ").replace(/( 0)+$/, "")}`);
        break;
      }
      case "again": game = await Game.load(code, number(step, 12345), game.keep() ?? new Uint8Array(KEPT), glass, seats, game.store()); break;
      case "cost": {
        const sorted = fastest.slice(from, picture).toSorted((a, b) => a - b);
        const at = (part: number): string => (sorted[Math.floor((sorted.length - 1) * part)] ?? 0).toFixed(2);
        say(`${sorted.length} pictures: one takes ${at(0.5)} ms, at most ${at(1)}, here and not on a handheld`);
        from = picture;
        break;
      }
      default: {
        const [one, two] = pads(step.word);
        run(number(step, TAP), one, two);
        // A handheld sees the button go up too.
        run(0, 0, 0);
      }
    }
  }
  say(`${title}: ${game.size} bytes of state`);
}

for (let round = 1; round <= ROUNDS; round++) await play(round === ROUNDS);
