/** The two programs of the menu in run.sh: `room` on the graphics chip, and `shell`, which the cores paint. Both are small scripts here, in the BusyBox shell. */
import { beforeAll, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { busyboxTools } from "./busybox";

const device = join(import.meta.dir, "../../device");
const folder = mkdtempSync(join(tmpdir(), "menus-"));
const tools = join(folder, "tools");
beforeAll(() => busyboxTools(tools));

/** Each start of `room` takes the next line of `plan`: show, fault, dark, deaf, stays, 5:WHY for a chip that does not open, or the code to end with. */
const ROOM = `echo room >> "$HOMEBOY_TMP/menus"
echo $$ > "$HOMEBOY_TMP/room-pid"
how=$(head -n 1 "$HOMEBOY_TMP/plan"); sed -i 1d "$HOMEBOY_TMP/plan"
shown() { : > "$HOMEBOY_TMP/homeboy-shown"; echo chip > "$HOMEBOY_TMP/homeboy-hall"; }
case $how in
  show) shown; exit 0 ;;
  fault) shown; kill -9 $$ ;;
  5:*) echo "painted \${how#5:}" > "$HOMEBOY_TMP/homeboy-hall"; exit 5 ;;
  dark) trap 'echo term >> "$HOMEBOY_TMP/menus"; exit 3' TERM; while :; do sleep 0.1; done ;;
  deaf) trap 'echo term >> "$HOMEBOY_TMP/menus"' TERM; while :; do sleep 0.1; done ;;
  stays) shown; trap 'echo term >> "$HOMEBOY_TMP/menus"; exit 3' TERM; while :; do sleep 0.1; done ;;
  *) exit "$how" ;;
esac`;
const SHELL = `echo shell >> "$HOMEBOY_TMP/menus"; exit 0`;

class Handheld {
  readonly home: string; readonly tmp: string; readonly proc: string; readonly sys: string; readonly here: string;
  constructor(name: string, room = true) {
    const base = join(folder, name);
    this.home = join(base, "home"); this.tmp = join(base, "tmp"); this.proc = join(base, "proc"); this.sys = join(base, "sys"); this.here = join(this.tmp, "handheld");
    for (const one of [this.home, this.here, join(this.proc, "bus/input"), join(this.proc, "sys/kernel"), join(this.sys, "devices/system/cpu/cpu0/cpufreq")]) mkdirSync(one, { recursive: true });
    writeFileSync(join(this.proc, "cpuinfo"), "hwserial\t: abc\n");
    writeFileSync(join(this.proc, "bus/input/devices"), 'N: Name="TRIMUI Player1"\n');
    writeFileSync(join(this.proc, "mounts"), `tmpfs ${join(this.tmp, "homeboy-ear")} tmpfs rw 0 0\n`);
    this.uptime(1000);
    writeFileSync(join(this.here, "handhelds"), "abc 1 one\n");
    writeFileSync(join(this.here, "version"), "one\n");
    for (const name of ["network.sh", "talk.sh", "blue.sh"]) writeFileSync(join(this.here, name), "exit 0\n");
    // Each one goes on under another name at once: guard.sh and install.sh end programs with the names `shell` and `room`, and they can run beside this test.
    const programs: [string, string][] = room ? [["shell", SHELL], ["room", ROOM]] : [["shell", SHELL]];
    for (const [name, text] of programs) {
      writeFileSync(join(base, `${name}.sh`), `${text}\n`);
      writeFileSync(join(this.here, name), `#!${join(tools, "sh")}\nexec ${join(tools, "sh")} ${join(base, `${name}.sh`)} "$@"\n`);
      chmodSync(join(this.here, name), 0o755);
    }
  }
  uptime(seconds: number): void { writeFileSync(join(this.proc, "uptime"), `${seconds}.25 ${seconds * 3}.00\n`); }
  plan(...steps: string[]): void { writeFileSync(join(this.tmp, "plan"), steps.map((step) => `${step}\n`).join("")); }
  run() {
    return Bun.spawn([join(tools, "sh"), join(device, "run.sh")], { env: { PATH: tools, HOMEBOY_HOME: this.home, HOMEBOY_TMP: this.tmp, HOMEBOY_PROC: this.proc, HOMEBOY_SYS: this.sys, HOMEBOY_SHOWN_WAIT: "1", HOMEBOY_TERM_WAIT: "2" }, stdout: "pipe", stderr: "pipe" });
  }
  /** Runs run.sh to its end, and gives what it said. */
  async once(): Promise<string> { const it = this.run(); expect(await it.exited).toBe(0); return new Response(it.stdout).text(); }
  menus(): string[] { return existsSync(join(this.tmp, "menus")) ? readFileSync(join(this.tmp, "menus"), "utf8").trim().split("\n") : []; }
  /** The version in menu-painted, and why. */
  painted(): string | undefined { const file = join(this.home, "menu-painted"); return existsSync(file) ? readFileSync(file, "utf8").split("\n")[0] : undefined; }
  why(): string | undefined { return readFileSync(join(this.home, "menu-painted"), "utf8").split("\n")[1]; }
  /** What the menu shows, for the crib. */
  hall(): string | undefined { const file = join(this.tmp, "homeboy-hall"); return existsSync(file) ? readFileSync(file, "utf8").trim() : undefined; }
  faults(): string[] { return readFileSync(join(this.tmp, "homeboy-faults"), "utf8").trim().split("\n"); }
}

/** The time in milliseconds until `menus` has the line. */
const when = async (it: Handheld, line: string): Promise<number> => {
  for (let i = 0; i < 1000; i++) { if (it.menus().includes(line)) return performance.now(); await Bun.sleep(20); }
  throw new Error(`no ${line} in ${it.menus().join(" ")}`);
};
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };

test.concurrent("with no room in the version, the painted menu runs as before", async () => {
  const it = new Handheld("none", false);
  await it.once();
  expect(it.menus()).toEqual(["shell"]);
  expect(it.painted()).toBeUndefined();
});

test.concurrent("a chip that does not open gives way to the painted menu at once, for the rest of this version", async () => {
  const it = new Handheld("five");
  it.plan("5:did not open", "show");
  expect(await it.once()).toContain("the painted menu takes over: the chip does not open");
  expect(it.menus()).toEqual(["room", "shell"]);
  expect(it.painted()).toBe("one");
  expect(it.why()).toBe("did not open");
  expect(it.hall()).toBe("painted did not open");
  // A start of run.sh again, as guard.sh does after a restart: memory is empty then, and the crib must still hear why.
  rmSync(join(it.tmp, "homeboy-hall"));
  await it.once();
  expect(it.menus()).toEqual(["room", "shell", "shell"]);
  expect(it.hall()).toBe("painted did not open");
  // A new version tries the chip again.
  writeFileSync(join(it.here, "version"), "two\n");
  await it.once();
  expect(it.menus()).toEqual(["room", "shell", "shell", "room"]);
});

test.concurrent("a chip that does not open and says no reason gives way to the painted menu too", async () => {
  const it = new Handheld("five-silent");
  it.plan("5:", "show");
  expect(await it.once()).toContain("the painted menu takes over: the chip does not open");
  expect(it.menus()).toEqual(["room", "shell"]);
  expect(it.why()).toBe("did not open");
  expect(it.hall()).toBe("painted did not open");
});

test.concurrent("one fault starts room again, and so does something new on the shelf", async () => {
  const it = new Handheld("one-fault");
  it.plan("fault", "4", "show");
  await it.once();
  expect(it.menus()).toEqual(["room", "room", "room"]);
  expect(it.painted()).toBeUndefined();
  expect(it.hall()).toBe("chip");
  expect(it.faults()).toEqual(["1000"]);
});

test.concurrent("three faults in ten minutes bring the painted menu, also over starts of run.sh", async () => {
  const it = new Handheld("three-faults");
  writeFileSync(join(it.tmp, "homeboy-faults"), "500\n");
  it.plan("fault", "show");
  await it.once();
  expect(it.painted()).toBeUndefined();
  it.uptime(1090);
  it.plan("fault");
  expect(await it.once()).toContain("the painted menu takes over: three faults in ten minutes");
  expect(it.menus()).toEqual(["room", "room", "room", "shell"]);
  expect(it.painted()).toBe("one");
  expect(it.hall()).toBe("painted three faults");
});

test.concurrent("faults more than ten minutes apart do not add up", async () => {
  const it = new Handheld("far-faults");
  writeFileSync(join(it.tmp, "homeboy-faults"), "100\n400\n");
  it.plan("fault", "show");
  await it.once();
  expect(it.menus()).toEqual(["room", "room"]);
  expect(it.painted()).toBeUndefined();
  expect(it.faults()).toEqual(["1000"]);
});

test.concurrent("a trap, which ends room with 1, is a fault too: three bring the painted menu, not the stock one", async () => {
  const it = new Handheld("breaks");
  it.plan("1", "1", "1");
  expect(await it.once()).toContain("the painted menu takes over: three faults in ten minutes");
  expect(it.menus()).toEqual(["room", "room", "room", "shell"]);
  expect(it.painted()).toBe("one");
});

test.concurrent("a room that shows nothing gets TERM, and no KILL when it ends", async () => {
  const it = new Handheld("dark");
  // From an earlier start: it does not count.
  writeFileSync(join(it.tmp, "homeboy-shown"), "");
  it.plan("dark");
  const started = performance.now();
  const run = it.run();
  const term = await when(it, "term");
  await when(it, "shell");
  expect(await run.exited).toBe(0);
  const said = await new Response(run.stdout).text();
  expect(term - started).toBeGreaterThan(900);
  expect(said).toContain("the painted menu takes over: no picture in 1 seconds");
  expect(it.hall()).toBe("painted no picture");
  expect(said).not.toContain("KILL");
  expect(it.menus()).toEqual(["room", "term", "shell"]);
  expect(it.painted()).toBe("one");
});

test.concurrent("a room that shows nothing and does not end on TERM gets KILL after the wait", async () => {
  const it = new Handheld("deaf");
  it.plan("deaf");
  const run = it.run();
  const term = await when(it, "term");
  const shell = await when(it, "shell");
  expect(await run.exited).toBe(0);
  expect(await new Response(run.stdout).text()).toContain("it does not end, so it gets KILL");
  expect(shell - term).toBeGreaterThan(1800);
  expect(alive(Number(readFileSync(join(it.tmp, "room-pid"), "utf8")))).toBe(false);
  expect(it.menus()).toEqual(["room", "term", "shell"]);
  expect(it.painted()).toBe("one");
});

test.concurrent("a TERM to run.sh ends the room too", async () => {
  const it = new Handheld("term");
  it.plan("stays");
  const run = it.run();
  await when(it, "room");
  await Bun.sleep(300);
  run.kill("SIGTERM");
  expect(await run.exited).toBe(1);
  await when(it, "term");
  expect(it.painted()).toBeUndefined();
});
