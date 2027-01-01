/** The script of the handheld against the real service, in the BusyBox shell. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeApp } from "../src/app";
import { release } from "../src/games";
import { Store } from "../src/store";
import { Talk } from "../src/talk";
import { busyboxTools } from "./busybox";
import { leftOut, PROGRAMS } from "../src/state";

const hash = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const folder = mkdtempSync(join(tmpdir(), "crib-"));
const tools = join(folder, "tools");
const store = new Store(join(folder, "crib"));
const cart = crypto.getRandomValues(new Uint8Array(60_000));
let spoil = (body: string): string => body;
const talk = new Talk(join(folder, "talk"));
const app = makeApp(store, { talk, tell: async () => {}, busy: () => false });
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (request) => {
  const answer = await app.fetch(request);
  return new URL(request.url).pathname === "/visit" ? new Response(spoil(await answer.text()), { status: answer.status }) : answer;
} });

beforeAll(() => busyboxTools(tools));
afterAll(() => server.stop(true));

function handheld(name: string, key = store.key()): string {
  const home = join(folder, name);
  mkdirSync(join(home, "shelf"), { recursive: true });
  writeFileSync(join(home, "crib-key"), `${key}\n`);
  return home;
}

async function visit(home: string, number: string): Promise<{ code: number; said: string }> {
  const run = Bun.spawn([join(tools, "sh"), join(import.meta.dir, "../../device/visit.sh"), number], {
    env: { PATH: tools, HOMEBOY_HOME: home, HOMEBOY_PROC: join(folder, "proc"), /* At the first place nobody answers, as when the handheld is away. */ HOMEBOY_CRIB: `http://127.0.0.1:1 http://127.0.0.1:${server.port}`, HOMEBOY_WORK: join(home, "work") }, stdout: "pipe", stderr: "pipe",
  });
  const said = await new Response(run.stdout).text() + await new Response(run.stderr).text();
  return { code: await run.exited, said };
}

test("a cart on the list comes to the shelf one time, and the crib hears what is there", async () => {
  const home = handheld("one");
  writeFileSync(join(home, "shelf/OWN.run"), "mine");
  store.put("1", "CATCH", cart);
  expect((await visit(home, "1")).said).toContain("visit done, 1 new");
  expect(hash(readFileSync(join(home, "shelf/CATCH.run")))).toBe(hash(cart));
  expect((await visit(home, "1")).said).toContain("visit done, 0 new");
  expect(readFileSync(join(home, "shelf/OWN.run"), "utf8")).toBe("mine");
  expect(store.news("1")?.has.map((one) => one.title)).toEqual(["CATCH", "OWN"]);
});

test("a better copy of a cart replaces the old one", async () => {
  const home = join(folder, "one");
  const better = cart.slice(0, 50_000);
  store.put("1", "CATCH", better);
  expect((await visit(home, "1")).said).toContain("visit done, 1 new");
  expect(hash(readFileSync(join(home, "shelf/CATCH.run")))).toBe(hash(better));
});

/** A cart with a label, as far as a version needs one. */
function labeled(version: number, body: string, news = ""): Uint8Array<ArrayBuffer> {
  const label = Buffer.alloc(72);
  label.writeUInt32LE(version, 0);
  label.write(news, 4, "latin1");
  label.write("HBCART03", 64, "latin1");
  return new Uint8Array(Buffer.concat([Buffer.from(body.repeat(50)), label]));
}

test("a newer version takes the place of the old one, and every version before it is there to go back to", async () => {
  const home = handheld("nine");
  const has = (name: string): string => existsSync(join(home, name)) ? hash(readFileSync(join(home, name))) : "";
  store.put("1", "OWL", labeled(1, "one"));
  await visit(home, "1");
  expect(has("shelf/OWL.run")).toBe(hash(labeled(1, "one")));
  // The same version, built again, takes its place and leaves no other one.
  store.put("1", "OWL", labeled(1, "eins"));
  await visit(home, "1");
  expect(has("shelf/OWL.run")).toBe(hash(labeled(1, "eins")));
  expect(existsSync(join(home, "older/OWL-1.run"))).toBe(false);
  // Two steps between two visits: the one in the middle comes too.
  store.put("1", "OWL", labeled(2, "two"));
  store.put("1", "OWL", labeled(300, "many"));
  expect((await visit(home, "1")).said).toContain("OWL-2 is here");
  expect(has("shelf/OWL.run")).toBe(hash(labeled(300, "many")));
  expect(has("older/OWL-1.run")).toBe(hash(labeled(1, "eins")));
  expect(has("older/OWL-2.run")).toBe(hash(labeled(2, "two")));
  // A friend gave a newer one than the list has.
  writeFileSync(join(home, "shelf/OWL.run"), labeled(301, "gift"));
  expect((await visit(home, "1")).said).toContain("the shelf has a newer one");
  expect(has("shelf/OWL.run")).toBe(hash(labeled(301, "gift")));
  expect((await visit(home, "1")).said).toContain("visit done, 0 new");
}, 60_000);

test("each handheld has its own list", async () => {
  expect((await visit(handheld("two"), "2")).said).toContain("visit done, 0 new");
});

const notes = (title: string): string[] => talk.lines(title).filter((line) => line.from === "note").map((line) => line.text);

test("a game that a friend gave comes on the list, brings the newest version now and each one after it, and the talk of the game says so", async () => {
  const [sam, alex] = [handheld("sam"), handheld("alex")];
  const has = (home: string): string => hash(readFileSync(join(home, "shelf/PUCK.run")));
  store.put("1", "PUCK", labeled(1, "one"));
  expect((await visit(sam, "1")).said).toContain("PUCK is here");
  writeFileSync(join(alex, "shelf/PUCK.run"), labeled(1, "one"));
  writeFileSync(join(alex, "shelf/HOMEBOY.run"), "no game has this name");
  writeFileSync(join(alex, "shelf/STRANGE.run"), "the crib never saw it");
  // His friend has a newer one before he comes.
  store.put("1", "PUCK", labeled(2, "two"));
  await visit(alex, "2");
  expect(has(alex)).toBe(hash(labeled(2, "two")));
  expect(store.holders("PUCK")).toEqual(["1", "2"]);
  expect(store.games("2")).toContain("STRANGE");
  expect(store.games("2")).not.toContain("HOMEBOY");
  expect(store.shelf("2").some((cart) => cart.title === "STRANGE")).toBe(false);
  await visit(alex, "2");
  expect(notes("PUCK")).toEqual(["Alex has this game now"]);
  // A release goes to both. The note comes with the number of a new version, and not with a repair.
  expect(release(store, talk, "PUCK", labeled(3, "three", "A faster ball"))).toEqual(["1", "2"]);
  release(store, talk, "PUCK", labeled(3, "drei", "A faster ball"));
  expect(notes("PUCK")).toEqual(["Alex has this game now", "Version 3: A faster ball"]);
  for (const [home, number] of [[sam, "1"], [alex, "2"]] as const) { await visit(home, number); expect(has(home)).toBe(hash(labeled(3, "drei", "A faster ball"))); }
  expect(release(store, talk, "NOBODY", labeled(1, "x"))).toEqual([]);
});

test("a game that a player deleted leaves his list and not the one of his friend, and comes back when the crib puts it", async () => {
  const [mine, his] = [handheld("del"), handheld("keeps")];
  const at = (name: string): boolean => existsSync(join(mine, name));
  store.put("1", "HOP", labeled(1, "hop"));
  store.put("2", "HOP", labeled(1, "hop"));
  await visit(mine, "1");
  await visit(his, "2");
  // What the menu does.
  mkdirSync(join(mine, "away"));
  writeFileSync(join(mine, "away/HOP.gone"), "1");
  renameSync(join(mine, "shelf/HOP.run"), join(mine, "away/HOP.run"));
  await visit(mine, "1");
  expect([at("shelf/HOP.run"), at("away/HOP.run"), at("away/HOP.gone")]).toEqual([false, true, false]);
  expect(store.holders("HOP")).toEqual(["2"]);
  // A new version goes to his friend alone.
  expect(release(store, talk, "HOP", labeled(2, "hop two"))).toEqual(["2"]);
  await visit(mine, "1");
  expect(at("shelf/HOP.run")).toBe(false);
  // The same file comes from the card, and a newer one from the crib.
  store.put("1", "HOP", labeled(1, "hop"));
  expect((await visit(mine, "1")).said).toContain("HOP is here");
  expect([at("shelf/HOP.run"), at("away/HOP.run")]).toEqual([true, false]);
  store.put("1", "HOP", labeled(2, "hop two"));
  await visit(mine, "1");
  expect(hash(readFileSync(join(mine, "shelf/HOP.run")))).toBe(hash(labeled(2, "hop two")));
});

test("no game takes the name of another talk", () => {
  for (const name of ["HOMEBOY", "1", "2", "../PUCK", "puck"]) expect(() => store.put("1", name, cart)).toThrow();
});

test("bin/crib deploy says who gets it, and ends with 1 when nobody has the game", async () => {
  const crib = async (...words: string[]): Promise<{ code: number; said: string }> => {
    const run = Bun.spawn(["bun", "run", join(import.meta.dir, "../src/cli.ts"), ...words], { env: { ...process.env, CRIB_HOME: store.folder, CRIB_BUILD: join(folder, "build") }, stdout: "pipe", stderr: "pipe" });
    const said = await new Response(run.stdout).text() + await new Response(run.stderr).text();
    return { code: await run.exited, said };
  };
  mkdirSync(join(folder, "build/handheld/carts"), { recursive: true });
  for (const title of ["PUCK", "MAZE"]) writeFileSync(join(folder, `build/handheld/carts/${title}.run`), labeled(4, "four", "Two balls"));
  expect((await crib("deploy", "PUCK")).said).toContain("Sam and Alex (handheld 1 and 2) get PUCK version 4: now when awake on a Wi-Fi, or else when there again.");
  const state = (await crib("state", "PUCK")).said;
  expect(state).toContain("PUCK: wanted 4 since ");
  expect(state).toContain("handheld 1 (Sam) has 3, and gets 4 when it is awake on a Wi-Fi. Last visit ");
  expect((await crib("state")).said).toContain(state.trim());
  expect((await crib("talk", "PUCK")).said).toContain("note: Version 4: Two balls");
  // One handheld alone gets a version, and the other one is not forgotten.
  expect(state).not.toContain("Only handheld");
  writeFileSync(join(folder, "build/handheld/carts/PUCK.run"), labeled(5, "five", "Three balls"));
  await crib("put", "1", "PUCK");
  const left = (await crib("state")).said;
  expect(left).toContain("PUCK: wanted 5 since ");
  expect(left).toMatch(/handheld 2 \(Alex\) .*\. Only handheld 1 was given 5: `bin\/crib deploy PUCK` gives it to both\. Last visit /);
  expect(left).not.toMatch(/handheld 1 \(Sam\) .*Only handheld/);
  await crib("deploy", "PUCK");
  expect((await crib("state", "PUCK")).said).not.toContain("Only handheld");
  // An old version that one of them gets back is for him alone.
  writeFileSync(join(folder, "build/handheld/carts/PUCK.run"), labeled(4, "four", "Two balls"));
  await crib("put", "1", "PUCK");
  expect((await crib("state", "PUCK")).said).not.toContain("Only handheld");
  await crib("deploy", "PUCK");
  const nobody = await crib("deploy", "MAZE");
  expect(nobody.code).toBe(1);
  expect(nobody.said).toContain("no handheld has MAZE");
  expect((await crib("say", "PUCC", "hi")).code).toBe(1);
  expect((await crib("say", "PUCK", "Try A")).said).toContain("Sam and Alex can read it");
  expect((await crib("say", "2", "Hi")).said).toContain("Alex can read it");
});

test("a handheld without the key gets nothing", async () => {
  const home = handheld("stranger", "0".repeat(32));
  expect((await visit(home, "1")).code).not.toBe(0);
  expect(existsSync(join(home, "shelf/CATCH.run"))).toBe(false);
});

test("an answer that someone changed or sent before is not used", async () => {
  const home = handheld("three");
  let old = "";
  spoil = (body) => { old = body; return body.replace("CATCH", "OTHER"); };
  expect((await visit(home, "1")).said).toContain("not from the crib");
  spoil = () => old;
  expect((await visit(home, "1")).said).toContain("not from the crib");
  spoil = (body) => body;
  expect(existsSync(join(home, "shelf/OTHER.run"))).toBe(false);
});

test("a cart that is damaged on the way does not come to the shelf", async () => {
  const home = handheld("four");
  const good = store.put("1", "CATCH", cart);
  writeFileSync(join(folder, "crib/carts", good.hash), cart.slice(1));
  const missed = await visit(home, "1");
  expect(missed.said).toContain("CATCH is damaged");
  expect(existsSync(join(home, "shelf/CATCH.run"))).toBe(false);
  // The crib heard of it, so the crib calls, and talk.sh does not come by itself too.
  expect(missed.code).toBe(1);
  expect(existsSync(join(home, "work/knows"))).toBe(true);
  writeFileSync(join(folder, "crib/carts", good.hash), cart);
  expect((await visit(home, "1")).code).toBe(0);
  expect(existsSync(join(home, "shelf/CATCH.run"))).toBe(true);
  expect(existsSync(join(home, "work/knows"))).toBe(true);
});

/** A version as bin/device packs it. */
function version(run: string): Uint8Array {
  const pack = join(folder, "pack");
  rmSync(pack, { recursive: true, force: true });
  mkdirSync(join(pack, "handheld"), { recursive: true });
  writeFileSync(join(pack, "handheld/run.sh"), run);
  const done = Bun.spawnSync(["tar", "-C", pack, "-czf", "-", "handheld"]);
  if (!done.success) throw new Error("tar");
  return done.stdout;
}

test("a new version of our programs comes one time and waits", async () => {
  const home = handheld("five");
  const wanted = store.update("2", version("echo new"));
  expect((await visit(home, "2")).said).toContain("a new version of our programs is here");
  expect(readFileSync(join(home, "new/run.sh"), "utf8")).toBe("echo new");
  expect(readFileSync(join(home, "new/version"), "utf8").trim()).toBe(wanted.hash);
  expect(existsSync(join(home, "coming"))).toBe(false);
  expect((await visit(home, "2")).said).not.toContain("version");
});

test("a version that did not work here does not come again, and the crib hears of it", async () => {
  const home = handheld("six");
  store.update("1", version("echo old"));
  await Bun.sleep(2);
  const wanted = store.update("2", version("echo bad"));
  expect(leftOut(store, "1", PROGRAMS)?.who).toBe("2");
  writeFileSync(join(home, "bad"), `${wanted.hash}\n`);
  await visit(home, "2");
  // So nobody must give it to the other one.
  expect(leftOut(store, "1", PROGRAMS)).toBeUndefined();
  expect(existsSync(join(home, "new"))).toBe(false);
  expect(store.news("2")?.bad).toBe(wanted.hash);
});

test("nobody was left out when his friend gave him the game", async () => {
  const home = handheld("gift");
  store.put("2", "GIFT", labeled(4, "four"));
  await Bun.sleep(2);
  store.put("1", "GIFT", labeled(5, "five"));
  expect(leftOut(store, "2", "GIFT")).toMatchObject({ who: "1", version: 5 });
  mkdirSync(join(home, "shelf"), { recursive: true });
  writeFileSync(join(home, "shelf/GIFT.run"), labeled(5, "five"));
  await visit(home, "2");
  expect(leftOut(store, "2", "GIFT")).toBeUndefined();
  for (const who of ["1", "2"] as const) store.drop(who, "GIFT");
});

test("a handheld with a strange version still gets a good one", async () => {
  const home = handheld("eight");
  writeFileSync(join(home, "bad"), "what is this\n");
  store.update("2", version("echo good"));
  expect((await visit(home, "2")).said).toContain("a new version of our programs is here");
});

test("a damaged version does not come in", async () => {
  const home = handheld("seven");
  const wanted = store.update("2", version("echo good"));
  writeFileSync(join(folder, "crib/carts", wanted.hash), version("echo other"));
  expect((await visit(home, "2")).said).toContain("the new version is damaged");
  expect(existsSync(join(home, "new"))).toBe(false);
});

test("a ticket gives the key one time", async () => {
  const ask = (word: string) => fetch(`http://127.0.0.1:${server.port}/key/${word}`, { method: "POST" });
  const word = store.ticket();
  expect((await ask("0".repeat(32))).status).toBe(403);
  expect((await (await ask(word)).text()).trim() === store.key()).toBe(true);
  expect((await ask(word)).status).toBe(403);
});

test("a handheld gets the key of the home Wi-Fi one time for a ticket, and never the password", async () => {
  const ask = (word: string): Promise<Response> => fetch(`http://127.0.0.1:${server.port}/wifi/${word}`, { method: "POST" });
  expect((await ask(store.ticket())).status).toBe(404);
  store.joinWifi("IEEE", "password");
  const word = store.ticket();
  const text = await (await ask(word)).text();
  // The example of IEEE 802.11i.
  expect(text).toContain("psk=f42c6fc52df0ebef9ebb4b90b38a5f902e83fe1b135a70e23aed762e9710a12e");
  expect(text).toContain("ssid=49454545");
  expect(text).not.toContain("password");
  expect((await ask(word)).status).toBe(403);
  expect((await ask("0".repeat(32))).status).toBe(403);
});

test("the labels of his games and of the two players come one time, and a new drawing comes again", async () => {
  const home = handheld("labels");
  const at = (name: string): string => { const file = join(home, "room", name); return existsSync(file) ? readFileSync(file, "utf8") : ""; };
  const label = (title: string, text: string) => ({ title, bytes: new Uint8Array(Buffer.from(text)) });
  for (const cart of store.shelf("2")) store.drop("2", cart.title);
  store.put("2", "MOON", labeled(1, "moon"));
  expect(store.keepLabels([label("PLAYER-2", "two"), label("PLAYER-1", "one"), label("MOON", "first"), label("OTHER", "o")])).toEqual(["PLAYER-2", "PLAYER-1", "MOON", "OTHER"]);
  // Programs that know no labels do not say so, and nobody calls them.
  store.tell("2", { at: "now", battery: 1, free: 1, has: [], failed: [] });
  expect(store.misses("2")).toBeUndefined();
  const { said } = await visit(home, "2");
  expect(said).toContain("visit done, 4 new");
  expect([at("MOON.label"), at("PLAYER-2.label"), at("PLAYER-1.label"), at("OTHER.label")]).toEqual(["first", "two", "one", ""]);
  // The second question of that visit said it.
  expect(store.misses("2")).toBeUndefined();
  expect((await visit(home, "2")).said).toContain("visit done, 0 new");
  expect(store.keepLabels([label("MOON", "second"), label("PLAYER-1", "one")])).toEqual(["MOON"]);
  expect(store.misses("2")).toBeDefined();
  // One that is damaged on the way leaves the old one, and the crib knows that it is not there.
  const file = store.cart(hash(new Uint8Array(Buffer.from("second")))) ?? "";
  writeFileSync(file, "secand");
  expect((await visit(home, "2")).code).toBe(1);
  expect(at("MOON.label")).toBe("first");
  expect(store.misses("2")).toBeDefined();
  writeFileSync(file, "second");
  expect((await visit(home, "2")).said).toContain("visit done, 1 new");
  expect(at("MOON.label")).toBe("second");
  expect(at("has").trim().split("\n").map((line) => line.split(" ")[0]).sort()).toEqual(["MOON", "PLAYER-1", "PLAYER-2"]);
  expect(store.misses("2")).toBeUndefined();
}, 60_000);

test("while two play together nothing comes over the radio, and after it all comes", async () => {
  const home = handheld("pair");
  const game = join(folder, "proc/77");
  mkdirSync(game, { recursive: true });
  writeFileSync(join(game, "environ"), "HOME=/\0HOMEBOY_PAIR=1 2 3\0");
  store.put("1", "DUEL", cart);
  const busy = await visit(home, "1");
  expect(busy.code).toBe(1);
  expect(busy.said).toContain("two play together");
  expect(existsSync(join(home, "shelf/DUEL.run"))).toBe(false);
  // talk.sh comes again as long as this file is not there.
  expect(existsSync(join(home, "work/knows"))).toBe(false);
  rmSync(game, { recursive: true });
  expect((await visit(home, "1")).code).toBe(0);
  expect(hash(readFileSync(join(home, "shelf/DUEL.run")))).toBe(hash(cart));
});

test("a visit that stops because the two began to play does not say that all labels are here", async () => {
  const home = handheld("began");
  mkdirSync(join(home, "room"));
  const game = join(folder, "proc/78");
  for (const one of store.shelf("2")) store.drop("2", one.title);
  store.put("2", "RIVER", labeled(1, "river"));
  store.keepLabels([{ title: "RIVER", bytes: new Uint8Array(Buffer.from("river label")) }]);
  // They begin after the crib answered, and before the first game comes.
  spoil = (body) => {
    mkdirSync(game, { recursive: true });
    writeFileSync(join(game, "environ"), "HOMEBOY_PAIR=1 2 3\0");
    return body;
  };
  try { expect((await visit(home, "2")).code).toBe(1); } finally { spoil = (body) => body; rmSync(game, { recursive: true, force: true }); }
  expect(existsSync(join(home, "shelf/RIVER.run"))).toBe(false);
  expect(existsSync(join(home, "room/whole"))).toBe(false);
  expect((await visit(home, "2")).said).toContain("the label of RIVER is here");
  expect(readFileSync(join(home, "room/RIVER.label"), "utf8")).toBe("river label");
  expect(store.misses("2")).toBeUndefined();
}, 60_000);
