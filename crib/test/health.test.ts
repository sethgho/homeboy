/** The looks at the handhelds: the probe in busybox against a folder that is made like a handheld, the faults, and the page. */
import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type Ask, EVERY, faultsOf, Health, overLogin, readProbe } from "../src/health";
import { makePage } from "../src/page";
import { type Handheld, Store } from "../src/store";
import { busyboxTools } from "./busybox";

const folder = mkdtempSync(join(tmpdir(), "health-"));
afterAll(() => rmSync(folder, { recursive: true }));
const [root, tools] = [join(folder, "root"), join(folder, "tools")];
const DAY = 24 * 3600_000;
const VERSION = "a".repeat(64);
const put = (path: string, text: string): void => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };

busyboxTools(tools);
/** This busybox has its own words before the ones of the folder, so what asks the kernel is a function here. */
const KERNEL = `pidof() { case $1 in shell) echo 70 ;; tailscaled) echo 71 ;; PUCK.run) echo 72 ;; *) return 1 ;; esac; }\ndmesg() { cat ${root}/dmesg; }\n`;
put("dmesg", "[    1.0] mmc0: new high speed SDIO card\n[47789.318133] [TXRX_ERR] TX confirm timeout(15s).\n");
put("proc/sys/kernel/random/boot_id", "11-22\n");
put("proc/timer_list", "Timer List Version: v0.8\nnow at 54869603798725 nsecs\n");
put("proc/uptime", "4000.51 9000.00\n");
put("proc/meminfo", "MemTotal:        1000000 kB\nMemAvailable:     775104 kB\n");
put("proc/mounts", `/dev/root / ext4 rw 0 0\n/dev/mmcblk1p1 ${root}/mnt/SDCARD exfat rw,relatime,errors=remount-ro 0 0\n`);
put("proc/72/stat", "72 (PUCK.run) R 1 1\n");
put("sys/class/power_supply/axp2202-battery/capacity", "83\n");
put("sys/class/power_supply/axp2202-battery/status", "Not charging\n");
put("sys/class/power_supply/axp2202-battery/health", "Good\n");
put("sys/class/thermal/thermal_zone0/temp", "51200\n");
put("sys/class/thermal/thermal_zone1/temp", "48000\n");
put("mnt/SDCARD/homeboy/programs/version", `${VERSION}\n`);
put("mnt/SDCARD/homeboy/shelf/HOP.run", "");
put("mnt/SDCARD/homeboy/shelf/PUCK.run", "");
put("tmp/homeboy-way", "home\n");
put("tmp/homeboy-hall", "chip\n");
put("tmp/homeboy-talk/up", "");
const start = (ms: string, made: number, there: number): string => `the start took ${ms} ms, the driver 19.08, the game and its house 5.76, the house and the field 50.28, the panel 0.84. The driver made ${made} programs, and ${there} were there\n`;
const ended = (pictures: number): string => `it ended by: a signal. ${pictures} pictures, 3 late, 0 too soon, the longest 1377.40, 0 things did not fit\n`;
put("tmp/handheld/log", `our menu starts at 12.1 s\n${start("3973.47", 29, 0)}${ended(21919)}a game starts: CATCH 2\na game starts: HOP 7\n${start("900.10", 5, 29)}`);

/** The real script, as it runs on a handheld. */
async function probe(before = ""): Promise<string> {
  const script = await Bun.file(join(import.meta.dir, "../src/probe.sh")).text();
  const child = Bun.spawn([join(tools, "sh"), "-s"], { stdin: new Blob([KERNEL, script]), stdout: "pipe", stderr: "pipe", env: { PATH: tools, HOMEBOY_ROOT: root, HOMEBOY_LOOKS: "2" } });
  // The menu writes this line each second.
  const beat = setInterval(() => put("tmp/homeboy-cost", before || "a picture takes  6.39 ms, at most 11.77, of 16.62;   1 late\n"), 200);
  try {
    const [out, wrong] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    expect(wrong).toBe("");
    return out;
  } finally { clearInterval(beat); }
}

test("the probe reads a handheld, and what is not there is not in it", async () => {
  const good = readProbe(await probe());
  expect(good).toMatchObject({
    boot: "11-22", up: 4000, battery: 83, power: "Not charging", cell: "Good", heat: 51, memory: 775104, mounted: "rw", programs: VERSION, hall: "chip", way: "home",
    talk: true, net: true, menu: true, broke: 0, hung: 0, radio: 0, game: "PUCK", faults: { card: 0, kernel: 0, memory: 0 }, pictures: { mean: 6.39, most: 11.77, late: 1, seconds: 1 },
    starts: [{ ms: 3973, made: 29, there: 0, pictures: 21919 }, { ms: 900, made: 5, there: 29, game: "HOP", version: 7 }],
  });
  expect(good.starts?.[0]).toEqual({ ms: 3973, made: 29, there: 0, pictures: 21919 });
  expect(good.card).toBeGreaterThan(0);
  expect(faultsOf({ ...good, card: 9e9 }, VERSION)).toEqual([]);

  // A game at rest, a dark screen, and all that can be wrong.
  put("proc/72/stat", "72 (PUCK.run) T 1 1\n");
  put("proc/mounts", `/dev/mmcblk1p1 ${root}/mnt/SDCARD exfat ro,relatime 0 0\n`);
  put("dmesg", "blk_update_request: I/O error, dev mmcblk1, sector 5\nInternal error: Oops: 96000005\nOut of memory: Kill process 9\n[54600.290329] [TXRX_ERR] TX confirm timeout(15s).\n");
  put("mnt/SDCARD/homeboy/bad", `${"b".repeat(64)}\n`);
  put("tmp/handheld/log", `our menu broke with 139\na game hangs\nour menu broke with 1\n${Array.from({ length: 9 }, (_, i) => start(`${i + 1}.5`, i, 0) + ended(i + 100)).join("")}a game starts: PUCK 21\n${start("50.5", 1, 2)}a game hangs\n${ended(300)}a game starts: HOP 8\n${ended(0)}`);
  unlinkSync(join(root, "tmp/homeboy-talk/up"));
  put("tmp/homeboy-hall", "painted three faults\n");
  rmSync(join(root, "sys/class/thermal"), { recursive: true });
  const poor = readProbe(await probe("half a line"));
  // Only the last six. A game that hangs has no end, and one that gives no picture has no start.
  expect(poor.starts?.map(({ ms, pictures }) => [ms, pictures])).toEqual([[6, 105], [7, 106], [8, 107], [9, 108], [50, undefined], [0, 0]]);
  expect(poor.starts?.slice(3).map(({ game, version }) => [game, version])).toEqual([[undefined, undefined], ["PUCK", 21], ["HOP", 8]]);
  expect(poor.game).toBeUndefined();
  expect(poor.pictures).toBeUndefined();
  expect(poor.heat).toBeUndefined();
  expect(faultsOf({ ...poor, card: 9e9 }, VERSION).map(({ kind }) => kind)).toEqual(["card", "card-errors", "kernel", "memory-full", "version", "menu-broke", "hall-painted", "game-hung", "radio-hung", "talk"]);
});

test("a version with only the painted menu is no fault, and a word that nobody knows is no reading", () => {
  expect(faultsOf({ ...readProbe(GOOD), programs: VERSION }, VERSION)).toEqual([]);
  expect(faultsOf({ ...readProbe(GOOD.replace("menu 1", "menu 1\nhall painted did not open")), programs: VERSION }, VERSION)).toMatchObject([{ kind: "hall-painted", looks: 2, text: expect.stringContaining("chip: did not open.") }]);
  expect(() => readProbe(GOOD.replace("menu 1", "menu 1\nhall <b>"))).toThrow();
});

test("a start that cannot be read does not cost the reading", () => {
  expect(readProbe(GOOD.replace("menu 1", "menu 1\nstarts 900/inf/29/5/HOP/7"))).toMatchObject({ battery: 90 });
  expect(readProbe(GOOD.replace("menu 1", "menu 1\nstarts 900/inf/29/5/HOP/7")).starts).toBeUndefined();
});

test("half an answer is no reading", () => { expect(() => readProbe("boot 1\nup 5\nfaults 0 0 0\n")).toThrow("not whole"); });

const GOOD = `boot x\nup 60\nbattery 90\npower Discharging\ncard 60000000\nmounted rw\nmemory 700000\nway home\ntalk 1\nnet 1\nmenu 1\nfaults 0 0 0\ncost 6.0 9.0 0\nend\n`;
/** A crib with a clock of its own. `says` is what each handheld answers. */
function crib(name: string) {
  const store = new Store(join(folder, name));
  const at = { now: Date.UTC(2026, 11, 25) };
  const says: Partial<Record<Handheld, string>> = {};
  const got: string[] = [];
  const homeboy = { away: false };
  const ask: Ask = async (who) => says[who] === undefined ? undefined : { text: says[who], place: "home" };
  const talked: Partial<Record<Handheld, number>> = {};
  const open = (): Health => new Health(store, ask, async (message) => { if (homeboy.away) throw new Error("away"); got.push(message); }, () => at.now, (who) => talked[who] ?? 0);
  const look = async (health: Health, times = 1): Promise<void> => { for (let i = 0; i < times; i++) { at.now += EVERY; await health.look(); } };
  return { store, at, says, got, homeboy, talked, open, look };
}

test("Homeboy hears of a fault one time, also after a new start of the service, and again when it comes back", async () => {
  const { says, got, homeboy, open, look } = crib("told");
  const health = open();
  says[1] = GOOD;
  await look(health, 3);
  expect(got).toEqual([]);
  // Nobody can take the words now, so they go with the next round.
  homeboy.away = true;
  says[1] = GOOD.replace("mounted rw", "mounted ro");
  await look(health);
  homeboy.away = false;
  await look(health, 3);
  expect(got).toHaveLength(1);
  expect(got[0]).toContain("- Handheld 1: The card can only be read.");
  health.close();
  const next = open();
  await look(next);
  expect(got).toHaveLength(1);
  // It is off, and that says nothing about the card.
  delete says[1];
  await look(next);
  expect(next.troubles()).toHaveLength(1);
  says[1] = GOOD;
  await look(next);
  expect(next.troubles()).toEqual([]);
  expect(next.troubles(0)).toHaveLength(1);
  says[1] = GOOD.replace("mounted rw", "mounted ro");
  await look(next);
  expect(got).toHaveLength(2);
  next.close();
});

test("a short thing is no fault, and one that stays is", async () => {
  const { says, got, open, look } = crib("short");
  const health = open();
  const late = GOOD.replace("cost 6.0 9.0 0", "game HOP\ncost 15.0 20.0 4");
  for (const text of [late, late, GOOD, late, late]) { says[2] = text; await look(health); }
  expect(got).toEqual([]);
  await look(health);
  expect(got[0]).toContain("- Handheld 2: HOP shows late pictures: 4 in 1 seconds.");
  health.close();
});

test("a handheld that is off is no fault, until a week is over or only its login is gone", async () => {
  const { at, says, got, talked, open, look } = crib("off");
  const health = open();
  says[1] = GOOD;
  await look(health);
  delete says[1];
  await look(health, 5);
  expect(got).toEqual([]);
  talked[1] = at.now + 3 * EVERY;
  await look(health, 3);
  expect(got).toHaveLength(1);
  expect(got[0]).toContain("the login of the server does not work");
  talked[1] = 0;
  await look(health);
  expect(health.troubles()).toEqual([]);
  at.now += 7 * DAY;
  await look(health, 2);
  expect(got).toHaveLength(2);
  expect(got[1]).toContain("- Handheld 1: Nobody heard from it for seven days.");
  health.close();
});

test("an answer that is no reading does not stop the looks, and old readings go", async () => {
  const { at, says, got, open, look } = crib("wrong");
  const health = open();
  says[1] = "what?";
  says[2] = GOOD;
  await look(health, 3);
  expect(got).toHaveLength(1);
  expect(got[0]).toContain("cannot be read");
  expect(health.since("2", 0)).toHaveLength(3);
  at.now += 91 * DAY;
  await look(health);
  expect(health.since("2", 0)).toHaveLength(1);
  health.close();
});

test("the page shows both, with a gap where one was off, and says when the looks stopped", async () => {
  const { store, at, says, open, look } = crib("page");
  const health = open();
  const page = async (): Promise<string> => (await makePage(store, health, () => at.now).request("/")).text();
  expect(await page()).toContain("The looks have stopped");
  says[1] = GOOD.replace("cost 6.0", "game PUCK\ncost 8.0");
  await look(health, 3);
  delete says[1];
  await look(health, 6);
  says[1] = GOOD.replace("menu 1\n", "");
  await look(health, 3);
  const text = await page();
  expect(text).toContain("The last look was just now");
  expect(text).toContain("Our menu does not run.");
  expect(text).toContain("No look has found it yet");
  expect(/class="line" d="([^"]+)"/.exec(text)?.[1]?.match(/M/g)).toHaveLength(2);
  expect(text).toContain("<td>PUCK</td><td>8.0</td>");
  at.now += 4 * EVERY;
  expect(await page()).toContain("The looks have stopped");
  health.close();
});

test("the login goes home first and then the closed way, and sends the probe", async () => {
  const state = join(folder, "login");
  mkdirSync(join(state, "ssh"), { recursive: true });
  expect(overLogin(state)).toBeUndefined();
  writeFileSync(join(state, "ssh/k"), "no key");
  const bin = join(folder, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "ssh"), `#!/bin/sh\necho "$*" >> ${state}/calls\ncase "$*" in *root@192.0.2.1*) exit 255 ;; *root@198.51.100.1*) grep -c "sleep 1" ;; *) echo half; exit 255 ;; esac\n`);
  chmodSync(join(bin, "ssh"), 0o755);
  const path = process.env.PATH;
  process.env.PATH = `${bin}:${path}`;
  try {
    const ask = overLogin(state);
    expect(await ask?.("1")).toEqual({ text: "1\n", place: "away" });
    expect(await ask?.("2")).toBeUndefined();
    expect((await Bun.file(join(state, "calls")).text()).trim().split("\n")).toHaveLength(4);
  } finally { process.env.PATH = path; }
});
