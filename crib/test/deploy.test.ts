/** docs/deploy.md: the script of the handheld against the real service, from a deploy to the words for the builder. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeApp, sign } from "../src/app";
import { Deploys } from "../src/deploys";
import { release } from "../src/games";
import { type State, states } from "../src/state";
import { type Handheld, Store } from "../src/store";
import { Talk } from "../src/talk";
import { busyboxTools } from "./busybox";

const folder = mkdtempSync(join(tmpdir(), "deploy-"));
const tools = join(folder, "tools");
const store = new Store(join(folder, "crib"));
const talk = new Talk(store.folder);
let clock = Date.now();
const app = makeApp(store, { clock: () => clock, talk, tell: async () => {}, busy: () => false });
/** What the way does to a file. */
let cart: (answer: Response, hash: string) => Response = (answer) => answer;
let asked = 0;
let lost = false;
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (request) => {
  const answer = await app.fetch(request);
  if (new URL(request.url).pathname === "/visit") { asked++; if (lost) return new Response("cut", { status: 502 }); }
  const [, kind, hash = ""] = new URL(request.url).pathname.split("/");
  return kind === "carts" ? cart(answer, hash) : answer;
} });
beforeAll(() => busyboxTools(tools));
afterAll(() => { server.stop(true); rmSync(folder, { recursive: true }); });

function handheld(who: Handheld): string {
  const home = join(folder, `home-${who}`);
  mkdirSync(join(home, "shelf"), { recursive: true });
  mkdirSync(join(home, "programs"), { recursive: true });
  writeFileSync(join(home, "crib-key"), `${store.key()}\n`);
  return home;
}
const homes: Record<Handheld, string> = { 1: handheld("1"), 2: handheld("2") };
async function visit(who: Handheld): Promise<number> {
  const home = homes[who];
  return Bun.spawn([join(tools, "sh"), join(import.meta.dir, "../../device/visit.sh"), who], {
    env: { PATH: tools, HOMEBOY_HOME: home, HOMEBOY_PROC: join(folder, "proc"), HOMEBOY_CRIB: `http://127.0.0.1:${server.port}`, HOMEBOY_TMP: join(home, "tmp"), HOMEBOY_WORK: join(home, "work"), HOMEBOY_PLAYED: join(home, "played") }, stdout: "ignore", stderr: "ignore",
  }).exited;
}
function labeled(version: number, body: string): Uint8Array<ArrayBuffer> {
  const label = Buffer.alloc(72);
  label.writeUInt32LE(version, 0);
  label.write("HBCART03", 64, "latin1");
  return new Uint8Array(Buffer.concat([Buffer.from(body.repeat(50)), label]));
}
const of = (who: Handheld, title: string): State | undefined => states(store, who).find((state) => state.title === title);
/** A question of talk.sh. With `wait` 0 it is the first one after a silence. True when the crib sends the handheld on a visit. */
async function calls(who: Handheld, wait: 0 | 1): Promise<boolean> {
  const text = `number ${who}\nnonce ${"0".repeat(32)}\nform 2\nwait ${wait}\n`;
  const answer = await app.request("/talk", { method: "POST", body: text, headers: { "x-sign": sign(store.key(), `talk\n${text}`) } });
  return (await answer.text()).includes("visit\n");
}
/** Each deploy has its own time. */
let deploysDone = 0;
const deployed = (): string => new Date(Date.UTC(2026, 0, 1, 0, deploysDone++)).toISOString();
const heard: string[] = [];
let away = false;
let now = Date.now();
const deploys = new Deploys(store, (title) => title !== "OLDGAME", async (title, text) => { if (away) throw new Error("no thread"); heard.push(`${title}: ${text}`); }, () => now);

test("a deploy needs one visit, and the crib knows after it that the version is there", async () => {
  store.put("1", "OWL", labeled(1, "one"));
  store.put("2", "OWL", labeled(1, "one"));
  await Promise.all([visit("1"), visit("2")]);
  release(store, talk, "OWL", labeled(2, "two"), undefined, deployed());
  // Another one before the first one arrived: that one is all that comes.
  release(store, talk, "OWL", labeled(3, "three"), undefined, deployed());
  expect(of("1", "OWL")).toMatchObject({ is: "waits", wanted: { version: 3 }, has: { version: 1 } });
  asked = 0;
  expect(await visit("1")).toBe(0);
  expect(asked).toBe(2);
  expect(of("1", "OWL")).toMatchObject({ is: "has", has: { version: 3 } });
  expect(of("2", "OWL")).toMatchObject({ is: "waits", has: { version: 1 } });
});

test("the builder hears it one time, when the version is everywhere", async () => {
  await deploys.look();
  expect(heard).toEqual([]);
  await visit("2");
  away = true;
  await deploys.look();
  away = false;
  // Not at once again, when its thread was away.
  await deploys.look();
  expect(heard).toEqual([]);
  now += 3600_000;
  await deploys.look();
  await deploys.look();
  expect(heard.splice(0)).toEqual(["OWL: Version 3 is on the handhelds of Sam and Alex. There is nothing to do."]);
});

test("the same deploy two times does nothing, and a build that we make again tells nobody", async () => {
  const before = store.shelf("1").find((one) => one.title === "OWL")?.since;
  release(store, talk, "OWL", labeled(3, "three"), undefined, deployed());
  expect(store.shelf("1").find((one) => one.title === "OWL")?.since).toBe(before);
  expect(await calls("1", 1)).toBe(false);
  release(store, talk, "OWL", labeled(3, "drei"));
  expect(of("1", "OWL")).toMatchObject({ is: "waits", has: { version: 3 } });
  await Promise.all([visit("1"), visit("2")]);
  expect(of("1", "OWL")?.is).toBe("has");
  await deploys.look();
  expect(heard).toEqual([]);
});

test("a handheld is called when it wakes, and not again and again while it cannot come", async () => {
  expect([await calls("1", 0), await calls("1", 1)]).toEqual([false, false]);
  store.put("1", "OWL", labeled(4, "four"));
  expect([await calls("1", 1), await calls("1", 1)]).toEqual([true, false]);
  // Something else that is new calls at once.
  store.put("1", "PUCK", labeled(1, "puck"));
  expect([await calls("1", 1), await calls("1", 1)]).toEqual([true, false]);
  // It slept. A Wi-Fi that comes and goes does not call each time.
  expect([await calls("1", 0), await calls("1", 1)]).toEqual([false, false]);
  clock += 61_000;
  expect([await calls("1", 1), await calls("1", 1)]).toEqual([true, false]);
  // Awake and it does not come: after one more minute, then two, then four, and so on.
  const waits: number[] = [];
  for (let minutes = 0; waits.length < 7; minutes++) { if (await calls("1", 1)) { waits.push(minutes); minutes = 0; } clock += 60_100; }
  expect(waits).toEqual([1, 2, 4, 8, 16, 30, 30]);
  await visit("1");
  expect([await calls("1", 0), await calls("1", 1)]).toEqual([false, false]);
});

test("a file that does not come is a fault with a reason, its builder hears it one time, and then that it is there", async () => {
  release(store, talk, "OWL", labeled(5, "five"), ["1"], deployed());
  cart = () => new Response("half of it");
  expect(await visit("1")).toBe(1);
  expect(of("1", "OWL")).toMatchObject({ is: "failed", times: 1, why: "it came damaged", has: { version: 4 } });
  await deploys.look();
  expect(heard).toEqual([]);
  // Each visit takes it one time, and the words after it take nothing.
  let loads = 0;
  const five = of("1", "OWL")?.wanted.hash;
  cart = (_, hash) => { if (hash === five) loads++; return new Response("no", { status: 500 }); };
  await visit("1");
  expect([loads, of("1", "OWL")?.times]).toEqual([1, 2]);
  await visit("1");
  await deploys.look();
  await deploys.look();
  expect(heard.splice(0)).toEqual(["OWL: Version 5 did not get to the handheld of Sam at 3 visits: it did not come over the Wi-Fi. The crib goes on with it."]);
  cart = (answer) => answer;
  expect(await visit("1")).toBe(0);
  await deploys.look();
  expect(heard.splice(0)).toEqual(["OWL: Version 5 is on the handheld of Sam. There is nothing to do."]);
});

test("our programs wait on the card until nobody plays, and the crib sees each step", async () => {
  const from = join(folder, "handheld");
  mkdirSync(from);
  writeFileSync(join(from, "run.sh"), "echo new");
  const { hash } = store.update("1", new Uint8Array(Bun.spawnSync(["tar", "-C", folder, "-czf", "-", "handheld"]).stdout));
  expect(of("1", "programs")?.is).toBe("waits");
  await visit("1");
  expect(of("1", "programs")?.is).toBe("ready");
  // An install is at work with it: a visit in this moment does not bring it a second time.
  renameSync(join(homes[1], "new"), join(homes[1], "next"));
  mkdirSync(join(homes[1], "tmp/homeboy-installs"), { recursive: true });
  writeFileSync(join(homes[1], "tmp/homeboy-installs/pid"), `${process.pid}`);
  await visit("1");
  expect(existsSync(join(homes[1], "new"))).toBe(false);
  // The power went in the middle of it. Then `next` is of no use, and the version comes again.
  rmSync(join(homes[1], "tmp"), { recursive: true });
  await visit("1");
  expect(of("1", "programs")?.is).toBe("ready");
  // He plays, so a visit is of no use. When our programs begin again the crib asks what is there.
  expect([await calls("1", 1), await calls("1", 1)]).toEqual([false, false]);
  rmSync(join(homes[1], "new"), { recursive: true });
  writeFileSync(join(homes[1], "programs/version"), `${hash}\n`);
  expect([await calls("1", 0), await calls("1", 1)]).toEqual([false, true]);
  await visit("1");
  expect(of("1", "programs")).toMatchObject({ is: "has", has: { hash } });
  writeFileSync(join(homes[1], "programs/version"), `${"a".repeat(64)}\n`);
  writeFileSync(join(homes[1], "bad"), `${hash}\n`);
  await visit("1");
  expect(of("1", "programs")?.is).toBe("refused");
  expect([await calls("1", 0), await calls("1", 1)]).toEqual([false, false]);
});

test("the handheld says what a version costs, and its builder hears it when that is too much", async () => {
  const play = (...lines: string[]): void => writeFileSync(join(homes[1], "played"), `${lines.join("\n")}\n`);
  play("OWL 5 3000 10 9000 14000", "OWL-3 3 9000 9000 30000 30000", "broken line", "gone 1 5 5 5 5");
  await visit("1");
  expect(existsSync(join(homes[1], "played"))).toBe(false);
  expect(store.costs("1")).toMatchObject({ OWL: { version: 5, pictures: 3000, late: 10, mean: 9000, most: 14000 } });
  await deploys.look();
  expect(heard).toEqual([]);
  play("OWL 5 1000 2 9000 15000", "OWL 5 2000 50 21000 30000");
  // The answer of the crib is lost two times, and the numbers count one time.
  lost = true;
  await visit("1");
  await visit("1");
  lost = false;
  await visit("1");
  await visit("1");
  expect(store.costs("1").OWL).toEqual({ version: 5, pictures: 6000, late: 62, mean: 13000, most: 30000 });
  await deploys.look();
  await deploys.look();
  expect(heard.splice(0)).toEqual(["OWL: Version 5 is slow on the handheld of Sam: 13.0 ms a picture, at most 30.0, and 62 late of 6000. A picture may take 12 ms."]);
  // Another version begins with nothing.
  store.put("1", "OWL", labeled(6, "six"));
  await visit("1");
  // The version before it was still running when this one came.
  play("OWL 5 9000 9000 30000 30000", "OWL 6 100 0 8000 9000");
  await visit("1");
  expect(store.costs("1").OWL).toEqual({ version: 6, pictures: 100, late: 0, mean: 8000, most: 9000 });
});

test("a repair of the same version begins with no cost, and its builder hears nothing of the build before it", async () => {
  const play = (line: string): void => writeFileSync(join(homes[1], "played"), `${line}\n`);
  store.put("1", "SLOW", labeled(5, "slow"));
  await visit("1");
  release(store, talk, "SLOW", labeled(5, "slower"), ["1"], deployed());
  await visit("1");
  play("SLOW 5 5000 5000 14000 30000");
  await visit("1");
  await deploys.look();
  expect(heard.splice(0).join()).toContain("Version 5 is slow");
  release(store, talk, "SLOW", labeled(5, "quick"), ["1"], deployed());
  await deploys.look();
  expect(heard.splice(0)).toEqual([]);
  await visit("1");
  expect(store.costs("1").SLOW).toBeUndefined();
  play("SLOW 5 5000 0 6000 9000");
  await visit("1");
  await deploys.look();
  expect(heard.splice(0)).toEqual(["SLOW: Version 5 is on the handheld of Sam. There is nothing to do."]);
  expect(store.costs("1").SLOW).toMatchObject({ mean: 6000, late: 0 });
});

test("another version of our programs that waits does not go in when the one that runs is the right one again", async () => {
  const pack = (text: string): Uint8Array<ArrayBuffer> => { writeFileSync(join(folder, "handheld/run.sh"), text); return new Uint8Array(Bun.spawnSync(["tar", "-C", folder, "-czf", "-", "handheld"]).stdout); };
  const good = pack("echo good");
  const { hash } = store.update("2", good);
  writeFileSync(join(homes[2], "programs/version"), `${hash}\n`);
  store.update("2", pack("echo wrong"));
  await visit("2");
  expect(of("2", "programs")?.is).toBe("ready");
  store.update("2", good);
  await visit("2");
  expect(existsSync(join(homes[2], "new"))).toBe(false);
  expect(of("2", "programs")?.is).toBe("has");
});

test("a visit that somebody ended holds the next one up no longer than a second", async () => {
  mkdirSync(join(homes[2], "work/on"));
  writeFileSync(join(homes[2], "work/on/pid"), "");
  store.put("2", "FREED", labeled(1, "freed"));
  await visit("2");
  expect(of("2", "FREED")?.is).toBe("has");
});

test("a file that the card does not give one time, or never, stops no visit", async () => {
  const work = join(homes[2], "work");
  // Nobody can take the sum of a folder.
  mkdirSync(join(homes[2], "shelf/BROKEN.run"));
  store.put("2", "OWL", labeled(8, "eight"));
  expect(await visit("2")).toBe(0);
  expect(of("2", "OWL")?.is).toBe("has");
  expect(existsSync(join(work, "sums/BROKEN"))).toBe(false);
  expect(readFileSync(join(work, "ask"), "utf8")).not.toContain("BROKEN");
  rmSync(join(homes[2], "shelf/BROKEN.run"), { recursive: true });
});

test("a build that we make again before the version arrived takes nothing away from its builder", async () => {
  release(store, talk, "OWL", labeled(7, "seven"), ["1"], deployed());
  release(store, talk, "OWL", labeled(7, "sieben"), ["1"]);
  await visit("1");
  await deploys.look();
  release(store, talk, "OWL", labeled(7, "sept"), ["1"]);
  await visit("1");
  await deploys.look();
  expect(heard.splice(0)).toEqual(["OWL: Version 7 is on the handheld of Sam. There is nothing to do."]);
  // A repair of the same version is a deploy of its own.
  release(store, talk, "OWL", labeled(7, "siete"), ["1"], deployed());
  await visit("1");
  await deploys.look();
  expect(heard.splice(0)).toHaveLength(1);
});

test("a visit in which hundreds of files do not come is not the last one", async () => {
  for (let i = 1; i <= 180; i++) store.put("2", "MANY", labeled(i, `many ${i}`));
  cart = () => new Response("no", { status: 500 });
  expect([await visit("2"), await visit("2")]).toEqual([1, 1]);
  expect(store.news("2")?.failed.length).toBeLessThanOrEqual(20);
  cart = (answer) => answer;
  await visit("2");
  expect(of("2", "MANY")?.is).toBe("has");
}, 60_000);

test("two builders that deploy at the same moment both get their game on the lists", async () => {
  const games = Array.from({ length: 8 }, (_, i) => `GAME${i}`);
  mkdirSync(join(folder, "build/handheld/carts"), { recursive: true });
  for (const title of games) writeFileSync(join(folder, `build/handheld/carts/${title}.run`), labeled(1, title));
  const ends = await Promise.all(games.map((title) => Bun.spawn(["bun", "run", join(import.meta.dir, "../src/cli.ts"), "put", "2", title], { env: { ...process.env, CRIB_HOME: store.folder, CRIB_BUILD: join(folder, "build") }, stdout: "ignore", stderr: "ignore" }).exited));
  expect(ends).toEqual(games.map(() => 0));
  expect(store.shelf("2").map(({ title }) => title)).toEqual(expect.arrayContaining(games));
  expect(readFileSync(join(store.folder, "versions.json"), "utf8")).toContain("GAME7");
});
