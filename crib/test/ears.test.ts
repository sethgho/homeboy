/** The script that starts the ears, in the BusyBox shell. The program with the model is a small script here that says how it was called. */
import { beforeAll, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { busyboxTools } from "./busybox";

const folder = mkdtempSync(join(tmpdir(), "ears-"));
const tools = join(folder, "tools");
beforeAll(() => busyboxTools(tools));

/** The end of a cart file, as bin/label makes it. */
function cart(title: string, named = ""): Buffer {
  const label = Buffer.alloc(664); label.write(title); label.write("HBCART03", 656);
  const front = Buffer.alloc(24); if (named) { front.write(named); front.write("HBNAMED1", 16); }
  return Buffer.concat([Buffer.from("PROGRAM".repeat(200)), named ? front : Buffer.from("ABCDEFGHIJKLMNOPQRSTUVWX"), label]);
}

class Handheld {
  readonly ears: string; readonly shelf: string; readonly ear: string; readonly memory: string;
  constructor(name: string, parakeet: boolean) {
    const home = join(folder, name);
    this.ears = join(home, "ears"); this.shelf = join(home, "shelf"); this.ear = join(home, "ear"); this.memory = join(home, "meminfo");
    for (const one of [join(this.ears, "parakeet"), this.shelf, this.ear]) mkdirSync(one, { recursive: true });
    writeFileSync(join(this.ears, "hear"), '#!/bin/sh\necho "$@"\n'); chmodSync(join(this.ears, "hear"), 0o755);
    if (parakeet) writeFileSync(join(this.ears, "parakeet/tokens.txt"), "x 0\n");
    this.has(600000);
  }
  has(free: number): void { writeFileSync(this.memory, `MemTotal: 998312 kB\nMemFree: 1000 kB\nMemAvailable: ${free} kB\nBuffers: 1 kB\n`); }
  async hear(): Promise<string> {
    const run = Bun.spawn([join(tools, "sh"), join(import.meta.dir, "../../device/hear.sh"), this.ears], { env: { PATH: tools, HOMEBOY_EAR: this.ear, HOMEBOY_MEMORY: this.memory }, stderr: "pipe" });
    expect(await run.exited).toBe(0);
    return readFileSync(join(this.ear, "words"), "utf8");
  }
  hints(): string[] { return readFileSync(join(this.ear, "hints"), "utf8").trim().split("\n"); }
}

test("Parakeet writes the words down, and the names of the shelf are its hints", async () => {
  const it = new Handheld("good", true);
  writeFileSync(join(it.shelf, "STICKFIGHT.run"), cart("STICK FIGHT"));
  writeFileSync(join(it.shelf, "EASTERTUSSLE.run"), cart("EASTERTUSSLE", "EASTER MURDER"));
  writeFileSync(join(it.shelf, "F-ZERO.run"), cart("F-ZERO"));
  writeFileSync(join(it.shelf, "RALLY2.run"), cart("RALLY 2"));
  const said = await it.hear();
  expect(said).toContain("--model-type=nemo_transducer");
  expect(said).toContain("--hotwords-file=hints");
  expect(said.trim().endsWith("said.wav")).toBe(true);
  expect(it.hints()).toEqual(["Homeboy", "Add", "Add a", "Add one", "Easter Murder", "F Zero", "Rally", "Stick Fight"]);
  // The shelf is the same, so nothing is made again. Then a game goes away.
  writeFileSync(join(it.ear, "hints"), "Homeboy\n");
  await it.hear();
  expect(it.hints()).toEqual(["Homeboy"]);
  rmSync(join(it.shelf, "STICKFIGHT.run"));
  await it.hear();
  expect(it.hints()).toEqual(["Homeboy", "Add", "Add a", "Add one", "Easter Murder", "F Zero", "Rally"]);
});

test("an empty shelf has the first hints", async () => {
  const it = new Handheld("empty", true);
  expect(await it.hear()).toContain("--model-type=nemo_transducer");
  expect(it.hints()).toEqual(["Homeboy", "Add", "Add a", "Add one"]);
});

test("the small model works while Parakeet is not there, and when a game needs the memory", async () => {
  const before = new Handheld("before", false);
  expect(await before.hear()).toContain("--moonshine-encoder=");
  const it = new Handheld("full", true);
  it.has(300000);
  expect(await it.hear()).toContain("--moonshine-encoder=");
  expect(existsSync(join(it.ear, "hints"))).toBe(false);
  it.has(600000);
  expect(await it.hear()).toContain("--model-type=nemo_transducer");
});
