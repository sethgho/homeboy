/** The page "Wi-Fi" of the menu: network.sh and wifi.sh in the BusyBox shell, with a false radio (air.ts). */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { escaped } from "./air";
import { busyboxTools } from "./busybox";

const folder = mkdtempSync(join(tmpdir(), "wifi-"));
const tools = join(folder, "tools");
const hex = (text: string): string => Buffer.from(text).toString("hex");
/** What the internet behind the Wi-Fi answers each handheld that does not get 204. */
const web = new Map<string, number>();
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => {
  const status = web.get(new URL(request.url).pathname.slice(1)) ?? 204;
  return new Response(status === 204 ? null : "<h1>Welcome to the hotel</h1>", { status });
} });

/**
 * This BusyBox takes its own `ifconfig`, `pidof` and `udhcpc` before each file with that name. They would do real work on this machine, and `pidof` finds real programs to stop.
 * So the scripts run as a copy that has other names for the three.
 */
const device = join(folder, "device");
const own_words = /\b(ifconfig|pidof|udhcpc)\b/g;

beforeAll(() => {
  busyboxTools(tools);
  mkdirSync(device);
  for (const name of ["network.sh", "wifi.sh"]) writeFileSync(join(device, name), readFileSync(join(import.meta.dir, "../../device", name), "utf8").replace(own_words, "air-$1"));
  for (const word of ["iw", "wpa_supplicant", "hostapd", "air-udhcpc", "air-ifconfig", "air-pidof"]) {
    writeFileSync(join(tools, word), `#!/bin/sh\nexec ${process.execPath} ${join(import.meta.dir, "air.ts")} ${word} "$@"\n`);
    chmodSync(join(tools, word), 0o755);
  }
});

interface Near { name: string; password?: string; signal?: number; suites?: string; privacy?: boolean; mute?: boolean }
const HOME: Near = { name: "Home % net", password: "home password", signal: -40 };
const home_file = `network={\n  ssid=${hex(HOME.name)}\n  scan_ssid=1\n  key_mgmt=WPA-PSK\n  psk="${HOME.password}"\n}\n`;

const running: Bun.Subprocess[] = [];
// The programs of the false radio end by themselves when their folder is gone.
afterAll(() => { for (const keeper of running) keeper.kill("SIGKILL"); rmSync(folder, { recursive: true, force: true }); void server.stop(true); });

/** A handheld with the page of the menu in our hands. */
class Handheld {
  readonly home: string;
  readonly tmp: string;
  readonly air: string;
  private beat: Timer | undefined;
  private count = 0;
  constructor(name: string, number: string, near: Near[], files: Record<string, string> = { wifi: home_file }) {
    [this.home, this.tmp, this.air] = [join(folder, name, "home"), join(folder, name, "tmp"), join(folder, name, "air")];
    for (const one of [this.home, this.tmp, this.air]) mkdirSync(one, { recursive: true });
    for (const [file, text] of Object.entries(files)) writeFileSync(join(this.home, file), text);
    writeFileSync(join(this.tmp, "homeboy.key"), "key of the link\n");
    this.around(near);
    const keeper = Bun.spawn([join(tools, "sh"), join(device, "network.sh"), "keep", number], {
      env: { PATH: tools, AIR: this.air, HOMEBOY_HOME: this.home, HOMEBOY_TMP: this.tmp, HOMEBOY_STOCK: join(this.home, "stock"), HOMEBOY_WEB: `http://127.0.0.1:${server.port}/${name}` },
      stdout: Bun.file(join(folder, name, "log")), stderr: "ignore",
    });
    running.push(keeper);
  }
  around(near: Near[]): void {
    writeFileSync(join(this.air, "nets"), JSON.stringify(near.map((one) => ({ name: hex(one.name), password: one.password ?? null, mute: one.mute ?? false }))));
    writeFileSync(join(this.air, "seen"), near.map((one, i) => [
      `BSS 02:00:00:00:00:0${i}(on wlan0)`, "\tfreq: 2412", `\tcapability: ESS ${one.password !== undefined || one.privacy === true ? "Privacy " : ""}ShortSlotTime (0x0411)`,
      `\tsignal: ${(one.signal ?? -60).toFixed(2)} dBm`, `\tSSID: ${escaped(hex(one.name))}`, "\tSupported rates: 1.0* 2.0*",
      ...(one.password !== undefined || one.suites !== undefined ? ["\tRSN:\t * Version: 1", "\t\t * Group cipher: CCMP", `\t\t * Authentication suites: ${one.suites ?? "PSK"}`] : []), "",
    ].join("\n")).join(""));
  }
  read(path: string): string { return existsSync(path) ? readFileSync(path, "latin1").trimEnd() : ""; }
  get way(): string { return this.read(join(this.tmp, "homeboy-way")); }
  get on(): string { return Buffer.from(this.read(join(this.tmp, "homeboy-wifi/on")), "hex").toString(); }
  get own(): string { return this.read(join(this.home, "wifi-own")); }
  get nets(): string[][] { return this.read(join(this.tmp, "homeboy-wifi/nets")).split("\n").map((line) => line.split(" ")); }
  get clash(): string { return this.read(join(this.air, "clash")); }
  runs(program: string): boolean {
    const run = join(this.air, "run", program);
    return existsSync(run) && readdirSync(run).length > 0;
  }
  private put(name: string, text: string): void {
    const path = join(this.tmp, "homeboy-wifi", name);
    writeFileSync(`${path}.part`, `${text}\n`, { mode: 0o600 });
    renameSync(`${path}.part`, path);
  }
  open(what = "look"): void {
    clearInterval(this.beat);
    this.put("open", what);
    this.beat = setInterval(() => this.put("open", what), 500);
  }
  close(): void { clearInterval(this.beat); rmSync(join(this.tmp, "homeboy-wifi/open"), { force: true }); }
  /** Asks, and gives back the last word about it. */
  async ask(what: string, name: string, password?: string): Promise<string> {
    const number = String(++this.count);
    this.put("ask", [number, what, hex(name), ...(password === undefined ? [] : [hex(password)])].join(" "));
    let word = "";
    await until(() => {
      const [of = "", said = ""] = this.read(join(this.tmp, "homeboy-wifi/told")).split(" ");
      word = of === number ? said : "";
      return word !== "" && word !== "joins";
    });
    return word;
  }
}

async function until(what: () => boolean): Promise<void> {
  // A wrong password alone takes up to 20 seconds, and more on a busy machine.
  const end = Date.now() + 45_000;
  while (!what()) {
    if (Date.now() > end) throw new Error(`waited too long for ${what}`);
    await Bun.sleep(20);
  }
}

/** Every word that a test must not find outside of the files for it. */
function tells(it: Handheld, ...secrets: string[]): boolean {
  const all = it.read(join(it.home, "../log")) + it.read(join(it.tmp, "homeboy-wifi/told"));
  return secrets.some((one) => all.includes(one) || all.includes(hex(one)));
}

test.concurrent("the page shows each network one time, the strongest first, with what it needs and if we know it", async () => {
  const it = new Handheld("list", "1", [
    { name: "Weak", password: "x", signal: -85 }, HOME, { name: "Cafe", signal: -60 }, { name: "Cafe", signal: -50 }, { name: "", password: "x", signal: -30 }, { name: "\0\0\0", signal: -30 },
    { name: "School", suites: "IEEE 802.1X", signal: -55 }, { name: "Old", privacy: true, signal: -70 }, { name: "New", suites: "SAE", signal: -71 }, { name: "homeboy", password: "x", signal: -20 }, { name: "Both", password: "x", suites: "PSK SAE", signal: -72 },
  ], { wifi: home_file, "wifi-own": `network={\n  ssid=${hex("Grandma")}\n  key_mgmt=NONE\n}\nnetwork={\n  ssid=${hex("Weak")}\n  psk="12345678"\n}\n` });
  await until(() => it.way === "home");
  expect(it.on).toBe(HOME.name);
  it.open();
  await until(() => it.nets.length > 5);
  expect(it.nets).toEqual([
    [hex(HOME.name), "100", "k", "k"], [hex("Cafe"), "100", "o", "-"], [hex("School"), "90", "u", "-"], [hex("Old"), "60", "x", "-"], [hex("New"), "58", "x", "-"], [hex("Both"), "56", "k", "-"], [hex("Weak"), "30", "k", "m"], [hex("Grandma"), "0", "a", "m"],
  ]);
  // It looks beside the Wi-Fi, so nothing ends for that.
  expect(it.way).toBe("home");
  it.around([HOME, { name: "Later" }]);
  await until(() => it.nets.some(([name]) => name === hex("Later")));
  // The radio is busy: what it saw before is still there.
  writeFileSync(join(it.air, "busy"), "");
  it.around([HOME, { name: "Last" }]);
  await until(() => it.nets.some(([name]) => name === hex("Last")));
  it.close();
  await Bun.sleep(3000);
  expect(it.way).toBe("home");
  expect(it.clash).toBe("");
}, 60_000);

const NAMES = [["It's \"Bob's\" $HOME `ls` 100% \\x41 #1", "a\"b'c $(ls) `x` \\ 100% #} \"q\" "], ["Mémé ☕ 家", "}ssid=\"x\" psk=# !"], [" two  spaces ", "\"\"\"\"\"\"\"\""], ["\nnetwork={\t\x01", "~!@#$%^&*()_+{}|:\"<>?`-=[]\\;',./ 0123456789 abcdefghijklmnopq"]] as const;
test.concurrent("a network with every sign in its name and its password works, is written down, and is there after a restart", async () => {
  for (const [i, [name, password]] of NAMES.entries()) {
    const it = new Handheld(`signs${i}`, "2", [HOME, { name, password }]);
    await until(() => it.way === "home");
    it.open();
    await until(() => it.nets.length === 2);
    expect(it.nets[1]).toEqual([hex(name), "80", "k", "-"]);
    expect(await it.ask("join", name, password)).toBe("on");
    expect(it.on).toBe(name);
    expect(it.way).toBe("home");
    await until(() => it.nets.some(([one, , , mark]) => one === hex(name) && mark === "m"));
    expect(it.own).toContain(`ssid=${hex(name)}\n`);
    expect(it.own).toContain(`psk="${password}"\n`);
    expect(statSync(join(it.home, "wifi-own")).mode & 0o777).toBe(0o600);
    expect(it.read(join(it.home, "wifi"))).toBe(home_file.trimEnd());
    expect(tells(it, name, password)).toBe(false);
    expect(readdirSync(join(it.tmp, "homeboy-wifi")).sort()).toEqual(["lease", "nets", "on", "open", "seen", "told"]);
    it.close();
    // Only this one is near now, and nobody types anything.
    const again = new Handheld(`signs${i}again`, "2", [{ name, password }], { wifi: home_file, "wifi-own": `${it.own}\n` });
    await until(() => again.way === "home");
    expect(again.on).toBe(name);
    expect(it.clash + again.clash).toBe("");
  }
}, 120_000);

test.concurrent("a wrong password says so, is not written down, and we are back at home", async () => {
  const it = new Handheld("wrong", "1", [HOME, { name: "Friend", password: "right password" }]);
  await until(() => it.way === "home");
  it.open("hold");
  expect(await it.ask("join", "Friend", "wrong password")).toBe("wrong");
  await until(() => it.on === HOME.name && it.way === "home");
  expect(it.own).toBe("");
  expect(tells(it, "Friend", "wrong password")).toBe(false);
  expect(await it.ask("join", "Friend", "right password")).toBe("on");
  expect(it.on).toBe("Friend");
  // A network that is not here, and one with no address.
  it.around([HOME, { name: "Friend", password: "right password" }, { name: "Mute", mute: true }]);
  expect(await it.ask("join", "Nowhere")).toBe("gone");
  expect(await it.ask("join", "Mute")).toBe("mute");
  expect(it.own.match(/network=/g)?.length).toBe(1);
  expect(it.clash).toBe("");
}, 90_000);

test.concurrent("with no Wi-Fi number 1 hosts the link: it ends for the page, and it comes back after it", async () => {
  const it = new Handheld("host", "1", [{ name: "Friend", password: "right password" }]);
  await until(() => it.way === "link");
  expect(it.runs("hostapd")).toBe(true);
  it.open();
  await until(() => it.nets[0]?.[0] === hex("Friend"));
  expect(it.runs("hostapd")).toBe(false);
  expect(await it.ask("join", "Friend", "wrong password")).toBe("wrong");
  it.close();
  await until(() => it.way === "link" && it.runs("hostapd"));
  // And from the link right onto a Wi-Fi.
  it.open("hold");
  expect(await it.ask("join", "Friend", "right password")).toBe("on");
  it.close();
  await Bun.sleep(3000);
  expect(it.way).toBe("home");
  expect(it.runs("hostapd")).toBe(false);
  expect(it.clash).toBe("");
}, 90_000);

test.concurrent("a network with a login page says so and is not written down, and one with no internet is", async () => {
  const it = new Handheld("login", "2", [HOME, { name: "Hotel" }, { name: "Cabin", password: "in the woods" }, { name: "Dead" }]);
  await until(() => it.way === "home");
  it.open("hold");
  web.set("login", 200);
  expect(await it.ask("join", "Hotel")).toBe("login");
  await until(() => it.on === HOME.name);
  web.set("login", 511);
  expect(await it.ask("join", "Hotel")).toBe("login");
  expect(it.own).toBe("");
  web.set("login", 204);
  expect(await it.ask("join", "Hotel")).toBe("on");
  expect(it.own).toContain(hex("Hotel"));
  expect(it.clash).toBe("");
}, 90_000);

test.concurrent("he can forget what he added, and never the home Wi-Fi", async () => {
  const own = `network={\n  ssid=${hex("Friend")}\n  psk="right password"\n}\nnetwork={\n  ssid=${hex("Grandma")}\n  key_mgmt=NONE\n}\n`;
  const it = new Handheld("forget", "2", [{ name: "Friend", password: "right password" }], { wifi: home_file, "wifi-own": own });
  await until(() => it.on === "Friend");
  it.open("hold");
  expect(await it.ask("forget", "Grandma")).toBe("forgot");
  await until(() => it.nets.length === 1);
  expect(it.on).toBe("Friend");
  expect(await it.ask("forget", HOME.name)).toBe("forgot");
  expect(it.read(join(it.home, "wifi"))).toBe(home_file.trimEnd());
  expect(await it.ask("forget", "Friend")).toBe("forgot");
  await until(() => it.on === "" && it.way === "");
  expect(it.own).toBe("");
  it.close();
  // Number 2 looks for the link of his friend now.
  await until(() => it.way === "link");
  expect(it.clash).toBe("");
}, 60_000);

test.concurrent("a menu that is gone does not hold the radio, and a sleep ends the page", async () => {
  const it = new Handheld("sleep", "1", [{ name: "Friend", password: "right password" }]);
  await until(() => it.way === "link");
  it.open();
  await until(() => it.nets.length === 1 && !it.runs("hostapd"));
  writeFileSync(join(it.tmp, "system_suspend"), "");
  await Bun.sleep(4000);
  expect(it.runs("hostapd") || it.runs("wpa_supplicant")).toBe(false);
  rmSync(join(it.tmp, "system_suspend"));
  await until(() => !it.runs("hostapd") && existsSync(join(it.tmp, "homeboy-wifi/open")));
  // The menu writes no more, and leaves the file behind.
  const { beat } = it as unknown as { beat: Timer };
  clearInterval(beat);
  await until(() => it.way === "link" && it.runs("hostapd"));
}, 60_000);

test.concurrent("a new password for a network that the crib knows too comes first", async () => {
  const it = new Handheld("newer", "2", [{ ...HOME, password: "the new password" }]);
  await until(() => existsSync(join(it.tmp, "homeboy-wifi")));
  it.open("hold");
  expect(await it.ask("join", HOME.name)).toBe("wrong");
  expect(await it.ask("join", HOME.name, "the new password")).toBe("on");
  expect(it.read(join(it.home, "wifi"))).toBe(home_file.trimEnd());
  it.close();
  const all = join(it.home, "all");
  await Bun.spawn([join(tools, "sh"), join(device, "network.sh"), "known", all], { env: { PATH: tools, HOMEBOY_HOME: it.home } }).exited;
  expect(it.read(all)).toBe(`${it.own}\n${home_file.trimEnd()}`);
}, 60_000);
