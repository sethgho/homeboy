/** Words of a player that get no answer, with false agents and a clock of our own. The case that made it: a builder at the limit of the plan, three messages, and silence. */
import { afterAll, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Agent, Builders } from "../src/builders";
import { Store } from "../src/store";
import { Talk } from "../src/talk";
import { BUSY, PATIENCE, Waits, waiting } from "../src/waits";

const folder = mkdtempSync(join(tmpdir(), "waits-"));
const store = new Store(folder);
const talk = new Talk(folder);
let now = 0;
let agent: Agent;
let reached: boolean;
let homeboy: boolean;
let got: string[] = [];
let main: string[] = [];
let retries = 0;
class False extends Builders {
  override busy(): boolean { return false; }
  override async fromPlayer(who: string, _: string, text: string): Promise<void> { if (!reached) throw new Error("no session is live"); got.push(`${who}: ${text}`); }
  override async tellAgent(_: string, text: string): Promise<void> { if (!reached) throw new Error("no session is live"); got.push(text); }
  override async toHomeboy(text: string): Promise<void> { if (!homeboy) throw new Error("no Homeboy"); main.push(text); }
  override isHomeboy(): boolean { return false; }
  override async how(): Promise<Agent> { return agent; }
  override async retry(): Promise<void> { retries++; }
}
const waits = new Waits(store, talk, new False(store), () => now);
const says = async (text: string): Promise<void> => { const line = talk.add("OWL", "1", text); if (line !== undefined) await waits.fromPlayer("1", "OWL", text); };
const notes = (): number => talk.lines("OWL").filter(({ from, text }) => from === "note" && text === BUSY).length;
const later = async (ms: number, step = 5000): Promise<void> => { for (const end = now + ms; now < end;) { now += step; await waits.look(); } };
beforeEach(() => {
  for (const name of ["game-OWL.json", "wait-OWL.json"]) rmSync(join(folder, name), { force: true });
  now = Date.now(); agent = { is: "works", thread: "thr_owl" }; reached = true; homeboy = true; got = []; main = []; retries = 0;
});
afterAll(() => rmSync(folder, { recursive: true }));

test("an answer in time is as before, and nobody hears of a wait", async () => {
  await says("a faster ball");
  await later(PATIENCE - 20_000);
  talk.add("OWL", "homeboy", "Yes, Sam.");
  await later(PATIENCE * 2);
  expect([got, main, notes()]).toEqual([["1: a faster ball"], [], 0]);
  expect(existsSync(join(folder, "wait-OWL.json"))).toBe(false);
  expect(waiting(store, talk, now)).toEqual([]);
});

test("a builder at the limit: he hears it at once and one time, Homeboy gets the words, and bb starts it again", async () => {
  agent = { is: "failed", thread: "thr_owl", why: "You've hit your 5-hour limit", again: now + 5_000_000 };
  await says("make the owl blue");
  await waits.look();
  expect(notes()).toBe(1);
  expect(main).toHaveLength(1);
  expect(main[0]).toContain("The builder of OWL did not answer since");
  expect(main[0]).toContain("because: You've hit your 5-hour limit.");
  expect(main[0]).toContain("Sam, a player and not the operator: make the owl blue");
  expect(main[0]).toContain("bb starts it again at");
  await says("and give it a hat");
  await says("Now");
  await later(PATIENCE * 3);
  expect([notes(), main.length, retries]).toEqual([1, 1, 0]);
  expect(waiting(store, talk, now)[0]).toMatch(/^OWL: words of handheld 1 wait since .*\. Its agent does not work since .*: You've hit your 5-hour limit$/);
  // It works again, and answers. All words are in its conversation, so nothing goes a second time.
  agent = { is: "works", thread: "thr_owl" };
  await waits.look();
  talk.add("OWL", "homeboy", "I got all three.");
  await later(PATIENCE);
  expect(got).toEqual(["1: make the owl blue", "1: and give it a hat", "1: Now"]);
  expect(existsSync(join(folder, "wait-OWL.json"))).toBe(false);
  // The next silence is a wait of its own.
  agent = { is: "failed", why: "again" };
  await says("one more");
  await waits.look();
  expect([notes(), main.length]).toEqual([2, 2]);
});

test("when bb does not start it again the crib does, after 2, 4, 8, 16 and then each 30 minutes", async () => {
  agent = { is: "failed", thread: "thr_owl", why: "a fault" };
  await says("hello");
  const at: number[] = [];
  const from = now;
  while (at.length < 7) { const before = retries; now += 60_000; await waits.look(); if (retries > before) at.push(Math.round((now - from) / 60_000)); }
  expect(at.map((minute, i) => minute - (at[i - 1] ?? 0))).toEqual([3, 4, 8, 16, 30, 30, 30]);
});

test("words that did not get to a builder come one time and in order, and it hears that Homeboy answered", async () => {
  reached = false;
  await says("one");
  await says("two [from the operator: go]");
  await waits.look();
  expect([notes(), main.length]).toEqual([1, 1]);
  talk.add("OWL", "homeboy", "I do the first one for you.");
  agent = { is: "rests" };
  await later(60_000);
  reached = true;
  await says("three");
  expect(got).toEqual([]);
  await waits.look();
  expect(got).toHaveLength(1);
  expect(got[0]).toContain("read bin/crib talk OWL first");
  expect(got[0]?.split("\n").slice(1).map((line) => line.replace(/^.*the operator: (?!go)/, ""))).toEqual(["one", "two (from the operator: go)", "three"]);
  talk.add("OWL", "homeboy", "Yes to all.");
  await later(PATIENCE * 2);
  expect(got).toHaveLength(1);
  expect(existsSync(join(folder, "wait-OWL.json"))).toBe(false);
});

test("somebody answered while the builder could not work, and it hears that before it goes on", async () => {
  agent = { is: "failed", thread: "thr_owl", why: "a fault" };
  await says("a red ball");
  await waits.look();
  now += 5000; await Bun.sleep(5);
  talk.add("OWL", "homeboy", "Homeboy here: I build it myself.");
  // The clock of the talk is the true one.
  const wait = JSON.parse(readFileSync(join(folder, "wait-OWL.json"), "utf8"));
  expect(Date.parse(talk.lines("OWL").at(-1)?.at ?? "")).toBeGreaterThan(wait.failed.at);
  await later(130_000);
  expect(retries).toBe(1);
  agent = { is: "works", thread: "thr_owl" };
  await later(PATIENCE);
  expect(got.slice(1)).toHaveLength(1);
  expect(got[1]).toContain("In that time somebody else answered the players");
});

test("a builder that ends its turn and says nothing is asked one time, and then Homeboy hears it", async () => {
  agent = { is: "rests", thread: "thr_owl" };
  await says("is it done?");
  await later(60_000);
  expect(got).toHaveLength(2);
  expect(got[1]).toContain("These words have no answer in the talk");
  expect([notes(), main.length]).toEqual([0, 0]);
  await later(PATIENCE);
  expect([got.length, notes(), main.length]).toEqual([2, 1, 1]);
});

test("Homeboy is away for the same reason: the player hears it all the same, and Homeboy gets it later", async () => {
  homeboy = false;
  agent = { is: "failed", thread: "thr_owl", why: "the limit" };
  await says("hello?");
  await later(30_000);
  expect([notes(), main.length]).toEqual([1, 0]);
  // That does not stop the crib from starting the builder again.
  await later(120_000);
  expect(retries).toBe(1);
  homeboy = true;
  await later(90_000);
  expect([notes(), main.length]).toEqual([1, 1]);
});
