/** The page "Bluetooth" of the menu: blue.sh in the BusyBox shell, with false headphones (blue.ts). */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmodSync, closeSync, constants, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { z } from "zod";
import type { Phones } from "./blue";
import { busyboxTools } from "./busybox";

const folder = mkdtempSync(join(tmpdir(), "blue-"));
const tools = join(folder, "tools");
const hex = (text: string): string => Buffer.from(text).toString("hex");
const [RED, BUDS, PHONE, FAR] = ["02:00:00:00:00:01", "02:00:00:00:00:02", "02:00:00:00:00:03", "02:00:00:00:00:04"];
type Near = z.input<typeof Phones>;

beforeAll(() => {
  busyboxTools(tools);
  for (const word of ["bluetoothctl", "dbus-send", "aplay"]) {
    writeFileSync(join(tools, word), `#!/bin/sh\nexec ${process.execPath} ${join(import.meta.dir, "blue.ts")} ${word} "$@"\n`);
    chmodSync(join(tools, word), 0o755);
  }
});
const running: Bun.Subprocess[] = [];
afterAll(async () => { for (const one of running) { one.kill("SIGTERM"); await one.exited; } rmSync(folder, { recursive: true, force: true }); });

async function until(what: () => boolean): Promise<void> {
  const end = Date.now() + 25_000;
  while (!what()) {
    if (Date.now() > end) throw new Error(`waited too long for ${what}`);
    await Bun.sleep(20);
  }
}

class Handheld {
  readonly tmp: string;
  readonly home: string;
  readonly air: string;
  readonly store: string;
  readonly keeper: Bun.Subprocess;
  private beat: Timer | undefined;
  private count = 0;
  constructor(private readonly name: string, near: Near, own = "", known: string[] = []) {
    [this.tmp, this.home, this.air, this.store] = [join(folder, name, "tmp"), join(folder, name, "home"), join(folder, name, "air"), join(folder, name, "store")];
    for (const one of [this.tmp, this.home, join(this.air, "class"), join(this.air, "known"), join(this.store, "02:AA/cache")]) mkdirSync(one, { recursive: true });
    this.around(near);
    if (own !== "") writeFileSync(join(this.home, "blue-own"), own);
    for (const one of known) writeFileSync(join(this.air, "known", one), "");
    this.keeper = Bun.spawn([join(tools, "sh"), join(import.meta.dir, "../../device/blue.sh"), "keep"], {
      env: { PATH: tools, AIR: this.air, HOMEBOY_TMP: this.tmp, HOMEBOY_HOME: this.home, HOMEBOY_BLUE_AIR: join(this.air, "class"), HOMEBOY_BLUE_STORE: this.store, HOMEBOY_BLUE_GREETS: "1" },
      stdout: Bun.file(join(folder, name, "log")), stderr: Bun.file(join(folder, name, "errors")),
    });
    running.push(this.keeper);
  }
  around(near: Near): void { writeFileSync(join(this.air, "phones"), JSON.stringify(near)); }
  read(path: string): string { return existsSync(path) ? readFileSync(path, "utf8").trimEnd() : ""; }
  blue(name: string): string { return this.read(join(this.tmp, "homeboy-blue", name)); }
  get pipe(): string { return join(this.tmp, "homeboy-blue/sound"); }
  get near(): string[] { return this.blue("near").split("\n"); }
  get own(): string { return this.read(join(this.home, "blue-own")); }
  get calls(): string { return this.read(join(this.air, "calls")); }
  get log(): string { return this.read(join(folder, this.name, "log")) + this.read(join(folder, this.name, "errors")); }
  private put(name: string, text: string): void {
    const path = join(this.tmp, "homeboy-blue", name);
    writeFileSync(`${path}.part`, `${text}\n`);
    renameSync(`${path}.part`, path);
  }
  async open(what = "look"): Promise<void> {
    await until(() => existsSync(join(this.tmp, "homeboy-blue/on")));
    clearInterval(this.beat);
    this.put("open", what);
    this.beat = setInterval(() => this.put("open", what), 500);
  }
  close(): void { clearInterval(this.beat); rmSync(join(this.tmp, "homeboy-blue/open"), { force: true }); }
  async ask(what: string, address: string): Promise<string> {
    const number = String(++this.count);
    this.put("ask", `${number} ${what} ${address}`);
    let word = "";
    await until(() => {
      const [of = "", said = ""] = this.blue("told").split(" ");
      word = of === number ? said : "";
      return word !== "" && word !== "joins";
    }).catch((error: unknown) => {
      // This waited too long in two runs of 30, and nobody knows why. So it says what it sees.
      const left = Bun.spawnSync(["ps", "--ppid", String(this.keeper.pid), "-o", "pid,etimes,stat,wchan:20,args"]).stdout.toString();
      throw new Error(`${what} ${number}: told "${this.blue("told")}", ask "${this.blue("ask")}", open "${this.blue("open")}"\n${this.calls.split("\n").slice(-6).join("\n")}\n${this.log}\n${left}`, { cause: error });
    });
    return word;
  }
  /** Headphones that go away: out of range, or off. */
  lose(address: string): void {
    rmSync(join(this.air, "known", `${address} on`), { force: true });
    rmSync(join(this.air, "class/hci0:11"), { recursive: true, force: true });
  }
  comeBack(address: string): void {
    writeFileSync(join(this.air, "known", `${address} on`), "");
    mkdirSync(join(this.air, "class/hci0:11"), { recursive: true });
  }
}
/** Writes as our programs do. False when nobody reads the pipe. */
function plays(path: string, bytes: number): boolean {
  try {
    const file = openSync(path, constants.O_WRONLY | constants.O_NONBLOCK);
    writeSync(file, new Uint8Array(bytes));
    closeSync(file);
    return true;
  } catch { return false; }
}

const AROUND: Near = [
  { address: PHONE, name: "A phone", class: 0x5a020c, rssi: -40 }, { address: RED, name: "Mémé's \"Red\" \\ $(ls)", rssi: -55 }, { address: BUDS, name: "Buds", class: 0, sink: true, rssi: -70, does: "no" },
  { address: "02:00:00:00:00:05", name: "", rssi: -30 }, { address: "02:00:00:00:00:06", name: "Television", class: 0x08043c, rssi: -35 }, { address: FAR, name: "Far", rssi: -99, does: "gone" }, { address: "02:00:00:00:00:07", name: "Deaf", rssi: -80, does: "deaf" },
];

test.concurrent("the list has only what is for the ears, the strongest first, and the names of the neighbours do not stay", async () => {
  const it = new Handheld("list", AROUND, `02:00:00:00:00:09 ${hex("Old")}\n`);
  for (const one of [RED, PHONE, "02:00:00:00:00:09"]) writeFileSync(join(it.store, "02:AA/cache", one), "[General]\nName=x\n");
  await it.open();
  await until(() => it.near.length === 5);
  expect(it.near).toEqual([`${RED} 90 - ${hex("Mémé's \"Red\" \\ $(ls)")}`, `${BUDS} 60 - ${hex("Buds")}`, `02:00:00:00:00:07 40 - ${hex("Deaf")}`, `${FAR} 0 - ${hex("Far")}`, `02:00:00:00:00:09 0 m ${hex("Old")}`]);
  // The list can be there before the search has said its number. 0 would be the group of this test, which never ends.
  await until(() => Number(it.read(join(it.air, "scans"))) > 0);
  const scan = Number(it.read(join(it.air, "scans")));
  it.close();
  await until(() => !existsSync(join(it.store, "02:AA/cache", RED)) && !existsSync(join(it.store, "02:AA/cache", PHONE)));
  expect(existsSync(join(it.store, "02:AA/cache/02:00:00:00:00:09"))).toBe(true);
  // Nobody looks around any more.
  await until(() => { try { process.kill(scan, 0); return false; } catch { return true; } });
  expect(it.log).not.toContain("Buds");
  expect(it.log).not.toContain(BUDS);
}, 40_000);

test.concurrent("it pairs, the sound goes through the pipe, and leaving takes the pipe away", async () => {
  const it = new Handheld("join", AROUND);
  await it.open("hold");
  expect(await it.ask("join", RED)).toBe("on");
  expect(it.blue("on")).toBe(`${RED} ${hex("Mémé's \"Red\" \\ $(ls)")}`);
  expect(it.own).toBe(`${RED} ${hex("Mémé's \"Red\" \\ $(ls)")}`);
  expect(existsSync(join(it.air, "known", `${RED} trusted`))).toBe(true);
  // One program ends and the next one begins: the headphones stay.
  expect(plays(it.pipe, 3200)).toBe(true);
  await until(() => it.read(join(it.air, "heard")) === "3200");
  await Bun.sleep(1500);
  expect(plays(it.pipe, 3200)).toBe(true);
  await until(() => it.read(join(it.air, "heard")) === "6400");
  expect(await it.ask("leave", RED)).toBe("left");
  expect(existsSync(it.pipe)).toBe(false);
  expect(it.blue("on")).toBe("");
  expect(it.own).toContain(RED);
  // He paired it before, so it does not pair again.
  const pairs = it.calls.split(" pair ").length;
  expect(await it.ask("join", RED)).toBe("on");
  expect(it.calls.split(" pair ").length).toBe(pairs);
  expect(await it.ask("forget", RED)).toBe("forgot");
  expect(it.own).toBe("");
  expect(existsSync(join(it.air, "known", `${RED} paired`))).toBe(false);
  it.close();
}, 60_000);

test.concurrent("what does not work says why, and is not written down as paired", async () => {
  const it = new Handheld("wrong", AROUND);
  await it.open("hold");
  expect(await it.ask("join", BUDS)).toBe("no");
  expect(await it.ask("join", FAR)).toBe("gone");
  expect(await it.ask("join", "02:00:00:00:00:99")).toBe("gone");
  expect(await it.ask("join", "$(touch${IFS}x)")).toBe("gone");
  expect(it.own).toBe("");
  expect(await it.ask("join", "02:00:00:00:00:07")).toBe("mute");
  expect(existsSync(it.pipe)).toBe(false);
  it.close();
}, 60_000);

test.concurrent("headphones that go away take the pipe with them, and they get the sound again when they call", async () => {
  const it = new Handheld("away", AROUND, `${RED} ${hex("Red")}\n`, [`${RED} paired`]);
  // One call after the start, with nobody on the page.
  await until(() => existsSync(it.pipe));
  expect(it.calls).toContain(`connect ${RED}`);
  it.lose(RED);
  // The pipe goes first, and the name a moment later.
  await until(() => !existsSync(it.pipe) && it.blue("on") === "");
  const calls = it.calls.split("connect ").length;
  await Bun.sleep(3000);
  // The radio does not call them again and again.
  expect(it.calls.split("connect ").length).toBe(calls);
  it.comeBack(RED);
  await until(() => existsSync(it.pipe));
  expect(plays(it.pipe, 800)).toBe(true);
  // A new version of our programs ends this one, and nothing stays.
  it.keeper.kill("SIGTERM");
  await it.keeper.exited;
  expect(existsSync(join(it.tmp, "homeboy-blue"))).toBe(false);
}, 60_000);

test.concurrent("a stranger who connects does not get the sound", async () => {
  const it = new Handheld("stranger", AROUND, `${FAR} ${hex("Far")}\n`);
  await until(() => existsSync(join(it.tmp, "homeboy-blue/on")));
  it.comeBack(RED);
  await Bun.sleep(4000);
  expect(existsSync(it.pipe)).toBe(false);
}, 30_000);
