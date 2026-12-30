/** The talk of the handheld against the real service, in the BusyBox shell. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeApp } from "../src/app";
import { mask } from "../src/mask";
import { Store } from "../src/store";
import { states } from "../src/state";
import { JOB_LASTS, Talk } from "../src/talk";
import { busyboxTools } from "./busybox";

const folder = mkdtempSync(join(tmpdir(), "talk-"));
const tools = join(folder, "tools");
const store = new Store(join(folder, "crib"));
const talk = new Talk(store.folder);
const heard: string[] = [];
const works = new Set<string>();
const app = makeApp(store, { talk, busy: (place) => works.has(place), tell: async (who, place, text) => {
  heard.push(`${who} in ${place}: ${text}`);
} });
/** What does not work now: every question of a path that has this in it. */
let away = "";
/** The questions that are open now. When the crib goes away, they end too. */
const open = new Set<() => void>();
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: async (request) => {
  const gone = (): boolean => away !== "" && request.url.includes(away);
  const none = Promise.withResolvers<Response>();
  const end = (): void => { if (gone()) none.resolve(new Response("away", { status: 503 })); };
  open.add(end); end();
  try { return await (gone() ? none.promise : Promise.race([app.fetch(request), none.promise])); } finally { open.delete(end); }
} });
function leave(what: string): void { away = what; for (const end of open) end(); }
const running: Bun.Subprocess[] = [];

async function until(what: () => boolean): Promise<void> {
  const end = Date.now() + 10_000;
  while (!what()) {
    if (Date.now() > end) throw new Error(`waited too long for ${what}`);
    await Bun.sleep(20);
  }
}

/** The first place where a handheld looks for the crib. Nobody answers there, as when it is away from home. The old version knows only one place. */
const NOBODY = "http://127.0.0.1:1 ";
const device = join(import.meta.dir, "../../device");
function start(home: string, number: string, script = join(device, "talk.sh")): Bun.Subprocess {
  const run = Bun.spawn([join(tools, "sh"), script, number], {
    env: { PATH: tools, HOMEBOY_HOME: home, HOMEBOY_CRIB: `${script.startsWith(device) ? NOBODY : ""}http://127.0.0.1:${server.port}`, HOMEBOY_TALK: join(home, "talk"), HOMEBOY_WORK: join(home, "visit"), HOMEBOY_WAY: join(home, "way") }, stdout: "inherit", stderr: "inherit",
  });
  running.push(run);
  return run;
}

function handheld(name: string, number: string, key = store.key()): string {
  const home = join(folder, name);
  mkdirSync(join(home, "shelf"), { recursive: true });
  writeFileSync(join(home, "crib-key"), `${key}\n`);
  writeFileSync(join(home, "way"), "home\n");
  start(home, number);
  return join(home, "talk");
}

const text = (path: string): string => existsSync(path) ? readFileSync(path, "utf8") : "";
let one = "";
beforeAll(() => {
  busyboxTools(tools);
  one = handheld("one", "1");
});
afterAll(() => { for (const run of running) run.kill(); void server.stop(true); });

test("what a player says comes to Homeboy one time, and the answer comes back", async () => {
  await until(() => existsSync(join(one, "say")));
  appendFileSync(join(one, "say"), "HOMEBOY make a game with 'dogs' & $(stars) 100% \\x41\n");
  await until(() => heard.length > 0);
  talk.add("1", "homeboy", "Yes! What are they called \u2014 the dogs?\nTell me.");
  await until(() => text(join(one, "said/HOMEBOY")).split("\n").length > 2);
  expect(text(join(one, "said/HOMEBOY"))).toBe("me make a game with 'dogs' & $(stars) 100% \\x41\nhomeboy Yes! What are they called - the dogs? Tell me.\n");
  expect(heard).toEqual(["1 in 1: make a game with 'dogs' & $(stars) 100% \\x41"]);
  expect(existsSync(join(one, "up"))).toBe(true);
  // The handheld writes this one after the words.
  await until(() => existsSync(join(one, "news/HOMEBOY")));
}, 20_000);

test("words that a player says while the crib is away come when it is back", async () => {
  leave("/");
  appendFileSync(join(one, "say"), "HOMEBOY are you there\n");
  await until(() => !existsSync(join(one, "up")));
  await Bun.sleep(2500);
  away = "";
  const back = Date.now();
  await until(() => heard.includes("1 in 1: are you there"));
  await until(() => existsSync(join(one, "up")));
  expect(Date.now() - back).toBeLessThan(5000);
}, 45_000);

test("a job whose asker is gone does not run, and the next one does", () => {
  const old = talk.order("2", "echo old");
  const later = old.id + JOB_LASTS + 1;
  expect(talk.job("2", old.id + JOB_LASTS)?.id).toBe(old.id);
  expect(talk.job("2", later)).toBeUndefined();
  const next = talk.order("2", "true");
  expect(talk.job("2")?.id).toBe(next.id);
  talk.drop("2", next.id);
});

test("a job runs one time on its own handheld, and its end comes back", async () => {
  const job = talk.order("1", `echo "a  b"; echo x >> ${join(folder, "ran")}; exit 3`);
  let done = talk.done("1", job.id);
  await until(() => (done = talk.done("1", job.id)) !== undefined);
  expect(done).toEqual({ code: 3, out: "a  b\n" });
  await Bun.sleep(600);
  expect(readFileSync(join(folder, "ran"), "utf8")).toBe("x\n");
  expect(talk.job("1")).toBeUndefined();
}, 20_000);

test("a message of a thousand letters comes whole", async () => {
  const long = "please make the ghost a bit faster ".repeat(28).trim();
  appendFileSync(join(one, "say"), `HOMEBOY ${long}\n`);
  await until(() => heard.includes(`1 in 1: ${long}`));
  await until(() => text(join(one, "said/HOMEBOY")).includes(`me ${long}\n`));
}, 20_000);

test("a handheld with another key gets nothing", async () => {
  const two = handheld("two", "2", "0".repeat(32));
  const job = talk.order("2", `echo y >> ${join(folder, "never")}`);
  await Bun.sleep(1500);
  expect(existsSync(join(two, "up"))).toBe(false);
  expect(talk.job("2")?.id).toBe(job.id);
  expect(existsSync(join(folder, "never"))).toBe(false);
}, 20_000);

test("a game on the list comes at once, with no cable and no wait", async () => {
  store.put("1", "CATCH", new Uint8Array(3000).fill(7));
  await until(() => existsSync(join(folder, "one/shelf/CATCH.run")));
  await until(() => states(store, "1").every(({ is }) => is === "has"));
  // One more visit tells the crib what is there now, and then it is quiet.
  await until(() => store.news("1")?.has.length === 1);
  const { at } = store.news("1") ?? {};
  await Bun.sleep(4000);
  expect(store.news("1")?.at).toBe(at);
}, 20_000);

test("a game has one talk for everybody who has it, and a player who gets the game sees what was said before", async () => {
  store.put("1", "PUCK", new Uint8Array(3000).fill(1));
  appendFileSync(join(one, "say"), "PUCK a faster ball\n../PUCK no\n");
  await until(() => heard.includes("1 in PUCK: a faster ball"));
  works.add("PUCK");
  talk.add("PUCK", "homeboy", "I make it faster.");
  await until(() => text(join(one, "said/PUCK")).split("\n").length > 2 && existsSync(join(one, "busy/PUCK")));
  const three = handheld("three", "2");
  await until(() => existsSync(join(three, "up")));
  await Bun.sleep(300);
  expect(existsSync(join(three, "said/PUCK"))).toBe(false);
  // His friend gives it to him: he visits at once, with no cable and no order.
  writeFileSync(join(folder, "three/shelf/PUCK.run"), new Uint8Array(3000).fill(1));
  await until(() => text(join(three, "said/PUCK")).split("\n").length > 3 && existsSync(join(three, "busy/PUCK")));
  expect(text(join(three, "said/PUCK"))).toBe("friend a faster ball\nhomeboy I make it faster.\nnote Alex has this game now\n");
  expect(existsSync(join(three, "news/PUCK"))).toBe(true);
  works.delete("PUCK");
  appendFileSync(join(three, "say"), "PUCK and a red one\n");
  await until(() => text(join(one, "said/PUCK")).endsWith("note Alex has this game now\nfriend and a red one\n") && text(join(three, "said/PUCK")).endsWith("me and a red one\n"));
  await until(() => !existsSync(join(one, "busy/PUCK")) && !existsSync(join(three, "busy/PUCK")));
}, 30_000);

test("what he saw is no news after a restart, and what he did not see is", async () => {
  const home = join(folder, "four");
  const now = join(home, "talk");
  talk.add("2", "homeboy", "old");
  mkdirSync(join(home, "shelf"), { recursive: true });
  writeFileSync(join(home, "shelf/PUCK.run"), new Uint8Array(3000).fill(1));
  handheld("four", "2");
  await until(() => existsSync(join(now, "news/HOMEBOY")) && existsSync(join(now, "news/PUCK")));
  // The menu takes it away when it shows the talk.
  rmSync(join(now, "news/HOMEBOY"));
  await until(() => existsSync(join(home, "seen/HOMEBOY")));
  expect(existsSync(join(home, "seen/PUCK"))).toBe(false);
  const run = running.at(-1);
  run?.kill();
  // It ends at once, and not when its question ends.
  const from = Date.now();
  await run?.exited;
  expect(Date.now() - from).toBeLessThan(1000);
  expect(existsSync(join(now, "said"))).toBe(false);
  start(home, "2");
  await until(() => text(join(now, "said/HOMEBOY")).includes("old") && existsSync(join(now, "news/PUCK")));
  expect(existsSync(join(now, "news/HOMEBOY"))).toBe(false);
}, 30_000);

test("each start of our programs makes one visit, so the crib knows which version runs", async () => {
  const number = "2";
  const home = join(folder, "starts");
  const programs = (hash: string): void => { mkdirSync(join(home, "programs"), { recursive: true }); writeFileSync(join(home, "programs/version"), `${hash}\n`); };
  programs("a".repeat(64));
  handheld("starts", number);
  await until(() => store.news(number)?.programs === "a".repeat(64));
  await until(() => existsSync(join(home, "visit/knows")));
  const run = running.at(-1);
  run?.kill(); await run?.exited;
  // The guard went back to the version before it.
  programs("b".repeat(64));
  start(home, number);
  await until(() => store.news(number)?.programs === "b".repeat(64));
  running.at(-1)?.kill(); await running.at(-1)?.exited;
}, 30_000);

