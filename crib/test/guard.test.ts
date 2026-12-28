/** A new version of our programs, from install.sh to guard.sh, in the BusyBox shell. The menu is a small script here. */
import { beforeAll, expect, test } from "bun:test";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { busyboxTools } from "./busybox";

const device = join(import.meta.dir, "../../device");
const folder = mkdtempSync(join(tmpdir(), "guard-"));
const tools = join(folder, "tools");
beforeAll(() => busyboxTools(tools));

/** Shows pictures until the player leaves. */
const WORKS = `echo "$(cat "$HOMEBOY_HOME/programs/version")" >> "$HOMEBOY_TMP/ran"; while [ ! -e "$HOMEBOY_TMP/leave" ]; do echo 1 > "$HOMEBOY_TMP/homeboy-cost"; sleep 0.1; done; exit 0`;
const BREAKS = "exit 1";
const HANGS = "sleep 5";
const HANGS_LATER = `echo 1 > "$HOMEBOY_TMP/homeboy-cost"; sleep 6`;
/** run.sh starts a menu that shows nothing, with the name that guard.sh looks for. */
const STARTS_MENU = `"$HOMEBOY_TMP/$HOMEBOY_MENUS" & echo $! > "$HOMEBOY_TMP/menu-pid"; wait`;

class Handheld {
  readonly home: string; readonly tmp: string; readonly starts: string;
  /** The name of its menu: no other program of this computer has it. */
  readonly menus = `m${crypto.randomUUID().slice(0, 8)}`;
  constructor(name: string) {
    this.home = join(folder, name, "home"); this.tmp = join(folder, name, "tmp"); this.starts = join(folder, name, "starts");
    for (const one of [this.home, this.tmp]) mkdirSync(one, { recursive: true });
  }
  private run(script: string, ...words: string[]) {
    return Bun.spawn([join(tools, "sh"), script, ...words], { env: { PATH: tools, HOMEBOY_HOME: this.home, HOMEBOY_TMP: this.tmp, HOMEBOY_STARTS: this.starts, HOMEBOY_TRIAL: "1", HOMEBOY_LOOK: "1", HOMEBOY_CONTACT: "3", HOMEBOY_TERM_WAIT: "2", HOMEBOY_MENUS: this.menus }, stdout: "pipe", stderr: "pipe" });
  }
  async install(version: string, menu: string, without?: string, carts: Record<string, string> = {}): Promise<number> {
    const from = join(folder, `${version}-${crypto.randomUUID()}`);
    mkdirSync(from);
    for (const name of ["guard.sh", "install.sh", "starter.sh", "shelve.sh"]) cpSync(join(device, name), join(from, name));
    for (const [name, text] of [["run.sh", menu], ["on-start.sh", `echo ${version} >> "$HOMEBOY_TMP/started"`], ["network.sh", "exit 0"], ["shell", "x"], ["version", version]] as const) if (name !== without) writeFileSync(join(from, name), `${text}\n`);
    mkdirSync(join(from, "carts"));
    for (const [name, text] of Object.entries(carts)) writeFileSync(join(from, "carts", `${name}.run`), text);
    return this.run(join(from, "install.sh"), from).exited;
  }
  /** Puts in the version that waits in `new`. */
  waiting(): Promise<number> { return this.run(join(device, "install.sh"), join(this.home, "new")).exited; }
  /** The first thing that a handheld runs from the card. */
  async power(): Promise<string> {
    await this.run(join(this.starts, "homeboy.sh")).exited;
    return readFileSync(join(this.tmp, "started"), "utf8").trim().split("\n").at(-1) ?? "";
  }
  /** What the stock script does after that. */
  restart() {
    cpSync(join(this.home, "programs"), join(this.tmp, "handheld"), { recursive: true });
    writeFileSync(join(this.tmp, "homeboy-guard"), "");
    return this.run(join(device, "guard.sh"));
  }
  has(name: string): boolean { return existsSync(join(this.home, name)); }
  read(name: string): string { return readFileSync(join(this.home, name), "utf8").trim(); }
  ran(): string[] { return readFileSync(join(this.tmp, "ran"), "utf8").trim().split("\n"); }
  leave(): void { writeFileSync(join(this.tmp, "leave"), ""); }
}

const until = async (what: () => boolean): Promise<void> => { for (let i = 0; i < 240 && !what(); i++) await Bun.sleep(50); expect(what()).toBe(true); };

test.concurrent("a version that shows pictures stays, and the one before it is still there", async () => {
  const it = new Handheld("works");
  await it.install("one", WORKS);
  let guard = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await guard.exited;
  await it.install("two", WORKS);
  expect(await it.power()).toBe("one");
  guard = it.restart();
  await guard.exited;
  expect(it.read("programs/version")).toBe("two");
  expect(it.read("previous/version")).toBe("one");
  expect(await it.power()).toBe("two");
});

for (const [name, menu] of [["breaks", BREAKS], ["hangs", HANGS], ["hangs after its first pictures", HANGS_LATER]] as const) {
  test.concurrent(`a version that ${name} makes room for the one before it`, async () => {
    const it = new Handheld(name);
    await it.install("one", WORKS);
    const first = it.restart();
    await until(() => !it.has("trial"));
    it.leave(); await first.exited;
    await it.install("two", menu);
    const guard = it.restart();
    await guard.exited;
    expect(it.read("programs/version")).toBe("one");
    expect(it.read("bad")).toBe("two");
    expect(it.has("trial")).toBe(false);
    expect(it.ran()).toEqual(["one", "one"]);
  });
}

test.concurrent("a version that takes the handheld down is gone after the restart", async () => {
  const it = new Handheld("down");
  await it.install("one", WORKS);
  const first = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await first.exited;
  await it.install("two", HANGS);
  const cut = it.restart();
  await until(() => it.has("tried"));
  cut.kill(9);
  await it.restart().exited;
  expect(it.read("programs/version")).toBe("one");
  expect(it.read("bad")).toBe("two");
});

test.concurrent("two installs before the first proves itself keep the good one to go back to", async () => {
  const it = new Handheld("twice");
  await it.install("one", WORKS);
  const first = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await first.exited;
  await it.install("two", BREAKS);
  await it.install("three", BREAKS);
  await it.restart().exited;
  expect(it.read("programs/version")).toBe("one");
});

test.concurrent("half a version, or one with a broken script, does not go in", async () => {
  const it = new Handheld("half");
  await it.install("one", WORKS);
  expect(await it.install("two", WORKS, "network.sh")).toBe(1);
  expect(await it.install("three", "if then")).toBe(1);
  expect(it.read("programs/version")).toBe("one");
});

test.concurrent("three starts with no menu bring the version before it back", async () => {
  const it = new Handheld("dead");
  await it.install("one", WORKS);
  let guard = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await guard.exited;
  await it.install("two", WORKS);
  guard = it.restart();
  await guard.exited;
  for (let i = 0; i < 3; i++) expect(await it.power()).toBe("two");
  expect(await it.power()).toBe("one");
  expect(it.read("bad")).toBe("two");
  // The menu is there again, so the count starts again.
  guard = it.restart(); await guard.exited;
  expect(it.has("starts")).toBe(false);
});

test.concurrent("a power cut in the middle of an install leaves a version that starts", async () => {
  const it = new Handheld("cut");
  await it.install("one", WORKS);
  const guard = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await guard.exited;
  // As install.sh has it between its two moves.
  renameSync(join(it.home, "programs"), join(it.home, "previous"));
  writeFileSync(join(it.home, "trial"), "");
  expect(await it.power()).toBe("one");
  expect(it.has("trial")).toBe(false);
});

test.concurrent("a version brings its games one time, and a newer one from a friend stays", async () => {
  const it = new Handheld("games");
  mkdirSync(join(it.home, "shelf"));
  const shelf = join(it.home, "shelf/CATCH.run");
  writeFileSync(shelf, "old");
  await it.install("one", WORKS, undefined, { CATCH: "built again", DODGE: "not on this shelf" });
  expect(readFileSync(shelf, "utf8")).toBe("built again");
  expect(it.has("shelf/DODGE.run")).toBe(false);
  writeFileSync(shelf, "from a friend");
  const guard = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await guard.exited;
  await it.power();
  expect(readFileSync(shelf, "utf8")).toBe("from a friend");
});

test.concurrent("a version that writes its pictures while the guard looks is not a bad one", async () => {
  // The file is empty most of the time, as it is for a moment at each write.
  const it = new Handheld("writes");
  await it.install("one", `while [ ! -e "$HOMEBOY_TMP/leave" ]; do : > "$HOMEBOY_TMP/homeboy-cost"; sleep 0.7; echo 1 > "$HOMEBOY_TMP/homeboy-cost"; sleep 0.15; done; exit 0`);
  const guard = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await guard.exited;
});

test.concurrent("an install by the cable takes away an older version that waits", async () => {
  const it = new Handheld("waits");
  mkdirSync(join(it.home, "new"), { recursive: true });
  writeFileSync(join(it.home, "new", "version"), "old");
  expect(await it.install("one", WORKS)).toBe(0);
  expect(it.has("new")).toBe(false);
});

for (const reaches of [false, true]) test.concurrent(`a version that shows pictures and ${reaches ? "reaches the crib stays" : "does not reach the crib makes room for the one before it"}`, async () => {
  const it = new Handheld(`reaches-${reaches}`);
  await it.install("one", WORKS);
  const first = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await first.exited;
  // The version before it reaches the crib.
  mkdirSync(join(it.tmp, "homeboy-talk")); writeFileSync(join(it.tmp, "homeboy-talk/up"), "");
  await it.install("two", WORKS);
  expect(it.has("unheard")).toBe(true);
  rmSync(join(it.tmp, "leave"));
  const guard = it.restart();
  // It reaches the crib while it is still on its trial, as a real one does.
  if (reaches) { await until(() => it.has("tried")); rmSync(join(it.home, "unheard")); }
  await until(() => !it.has("trial"));
  await Bun.sleep(3500);
  // For a moment there is no `programs` while the version before it comes back, and `unheard` goes after that.
  if (!reaches) await until(() => !it.has("unheard"));
  expect(it.read("programs/version")).toBe(reaches ? "two" : "one");
  expect(it.has("bad")).toBe(!reaches);
  expect(it.has("unheard")).toBe(false);
  it.leave(); await guard.exited;
}, 20_000);

test.concurrent("two installs at the same time do not mix", async () => {
  const it = new Handheld("both");
  mkdirSync(join(it.tmp, "homeboy-installs"));
  writeFileSync(join(it.tmp, "homeboy-installs/pid"), `${process.pid}`);
  expect(await it.install("one", WORKS)).toBe(2);
  expect(it.has("programs")).toBe(false);
  // Somebody ended the other one, and it holds nothing up.
  for (const pid of ["4194304", ""]) {
    mkdirSync(join(it.tmp, "homeboy-installs"), { recursive: true });
    writeFileSync(join(it.tmp, "homeboy-installs/pid"), pid);
    expect(await it.install("one", WORKS)).toBe(0);
  }
  expect(existsSync(join(it.tmp, "homeboy-installs"))).toBe(false);
});

test.concurrent("a version that is in already does not go in a second time, so the way back stays", async () => {
  const it = new Handheld("again");
  await it.install("one", WORKS);
  rmSync(join(it.home, "trial"));
  await it.install("two", WORKS);
  cpSync(join(it.home, "programs"), join(it.home, "new"), { recursive: true });
  expect(await it.waiting()).toBe(1);
  expect([it.read("programs/version"), it.read("previous/version")]).toEqual(["two", "one"]);
});

test.concurrent("two that want the same waiting version at the same time put it in one time, and whole", async () => {
  const it = new Handheld("race");
  await it.install("one", WORKS);
  rmSync(join(it.home, "trial"));
  cpSync(join(it.home, "programs"), join(it.home, "new"), { recursive: true });
  writeFileSync(join(it.home, "new/version"), "two\n");
  for (let i = 0; i < 40; i++) writeFileSync(join(it.home, `new/carts/GAME${i}.run`), "x".repeat(5000));
  const ends = await Promise.all([it.waiting(), it.waiting(), it.waiting()]);
  expect(ends.filter((code) => code === 0).length).toBe(1);
  expect(it.read("programs/version")).toBe("two");
  expect(it.has("programs/carts/GAME39.run")).toBe(true);
  expect(it.read("previous/version")).toBe("one");
});

for (const ends of [true, false]) test.concurrent(`a menu that ${ends ? "ends on TERM gets no KILL" : "does not end on TERM gets KILL only after the wait"}`, async () => {
  const it = new Handheld(`menu-${ends}`);
  await it.install("one", WORKS);
  const first = it.restart();
  await until(() => !it.has("trial"));
  it.leave(); await first.exited;
  // On TERM it puts its things away for half a second, or it does not end at all.
  const menu = join(it.tmp, it.menus);
  writeFileSync(menu, `#!${join(tools, "sh")}\ntrap 'echo term >> "${it.tmp}/menu-log"${ends ? `; sleep 0.5; echo ended >> "${it.tmp}/menu-log"; exit 3` : ""}' TERM\nwhile :; do sleep 0.1; done\n`);
  chmodSync(menu, 0o755);
  await it.install("two", STARTS_MENU);
  const guard = it.restart();
  const log = join(it.tmp, "menu-log");
  await until(() => existsSync(log));
  const term = performance.now();
  const pid = Number(readFileSync(join(it.tmp, "menu-pid"), "utf8"));
  await until(() => { try { process.kill(pid, 0); return false; } catch { return true; } });
  const gone = performance.now() - term;
  await guard.exited;
  expect(readFileSync(log, "utf8").trim().split("\n")).toEqual(ends ? ["term", "ended"] : ["term"]);
  if (ends) expect(gone).toBeLessThan(1500); else expect(gone).toBeGreaterThan(1800);
  expect(it.read("programs/version")).toBe("one");
  expect(it.read("bad")).toBe("two");
});

test.concurrent("a new version tries the menu of the graphics chip again", async () => {
  const it = new Handheld("chip-again");
  await it.install("one", WORKS);
  writeFileSync(join(it.home, "menu-painted"), "one\n");
  await it.install("two", WORKS);
  expect(it.has("menu-painted")).toBe(false);
});
