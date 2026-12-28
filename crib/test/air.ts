/**
 * The radio of a handheld, for tests: `iw`, `wpa_supplicant`, `hostapd`, `udhcpc`, `ifconfig` and `pidof` as far as our scripts use them. The folder AIR has what is around:
 *   seen     what `iw scan` says
 *   nets     JSON: for each network its name in hex, its password or null, and what is wrong with it
 *   link     the name of the network that we are on, in hex, and `proved` when it took the password too
 *   clash    a line each time that two programs had their hands on the radio at once
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";

export const Net = z.object({ name: z.string(), password: z.string().nullable(), mute: z.boolean().default(false) });
const air = process.env["AIR"] ?? "";
// `air-pidof air-udhcpc` is `pidof udhcpc`: wifi.test.ts says why.
const [program = "", ...words] = process.argv.slice(2).map((word) => word.replace(/^air-/, ""));
const at = (name: string): string => join(air, name);
const read = (name: string): string => existsSync(at(name)) ? readFileSync(at(name), "utf8") : "";

/** As iw writes a name: a strange sign, a backslash, and a space at an end are \xNN. */
export const escaped = (hex: string): string => {
  const bytes = [...Buffer.from(hex, "hex")];
  return bytes.map((byte, i) => (byte > 32 && byte < 127 && byte !== 92) || (byte === 32 && i > 0 && i < bytes.length - 1) ? String.fromCharCode(byte) : `\\x${byte.toString(16).padStart(2, "0")}`).join("");
};

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
function pids(name: string): number[] {
  const folder = at(`run/${name}`);
  return existsSync(folder) ? readdirSync(folder).map(Number).filter(alive) : [];
}
function clash(text: string): void { appendFileSync(at("clash"), `${text}\n`); }

/** The configuration as wpa_supplicant reads it. */
function config(path: string): { name: string; password: string | null }[] {
  return readFileSync(path, "latin1").split(/^\s*network=\{$/m).slice(1).map((block) => {
    const line = (key: string): string => block.match(new RegExp(`^\\s*${key}=(.*)$`, "m"))?.[1] ?? "";
    const inner = (text: string): string => text.slice(1, text.lastIndexOf('"'));
    const name = line("ssid").startsWith('"') ? Buffer.from(inner(line("ssid")), "latin1").toString("hex") : line("ssid");
    return { name, password: line("psk") === "" ? null : inner(line("psk")) };
  });
}

async function stays(name: string, work: () => Promise<void>): Promise<never> {
  mkdirSync(at(`run/${name}`), { recursive: true });
  writeFileSync(at(`run/${name}/${process.pid}`), "");
  let said = "";
  say = (text) => { said += `${text}\n`; };
  // What it says comes out at its end, as with a file in the place of a terminal.
  process.on("SIGTERM", () => { process.stdout.write(said); if (name !== "udhcpc") for (const file of ["link", "proved"]) rmSync(at(file), { force: true }); rmSync(at(`run/${name}/${process.pid}`)); process.exit(0); });
  await work();
  // The test took its folder away, so it is over.
  for (;;) { await Bun.sleep(1000); if (!existsSync(air)) process.exit(0); }
}
let say = (text: string): void => { console.log(text); };

/** The program goes on in the background. */
function behind(): void {
  Bun.spawn([process.execPath, import.meta.path, program, "stays", ...words.filter((word) => word !== "-B")], { env: process.env, stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();
  while (pids(program).length === 0) Bun.sleepSync(10);
}

async function supplicant(): Promise<void> {
  const known = config(words.find((word) => word.startsWith("-c"))?.slice(2) ?? "");
  const nets = z.array(Net).parse(JSON.parse(read("nets") || "[]"));
  const tired = new Set<string>();
  for (;;) {
    const one = known.find((k) => !tired.has(k.name + k.password) && nets.some((net) => net.name === k.name));
    const net = nets.find((n) => n.name === one?.name);
    await Bun.sleep(200);
    if (!existsSync(air)) process.exit(0);
    if (one === undefined || net === undefined) continue;
    writeFileSync(at("link"), net.name);
    if (net.password === one.password) { if (!net.mute) writeFileSync(at("proved"), net.name); say("wlan0: CTRL-EVENT-CONNECTED - Connection to 02:00 completed"); return; }
    await Bun.sleep(700);
    rmSync(at("link"), { force: true });
    say("wlan0: WPA: 4-Way Handshake failed - pre-shared key may be incorrect");
    tired.add(one.name + one.password);
  }
}

async function main(): Promise<number> {
  const text = words.join(" ");
  switch (program) {
    case "pidof": {
      const found = words.flatMap(pids);
      if (found.length > 0) console.log(found.join(" "));
      return found.length > 0 ? 0 : 1;
    }
    case "iw": {
      if (text.endsWith(" link")) { console.log(read("link") === "" ? "Not connected." : `Connected to 02:00:00:00:00:01 (on wlan0)\n\tSSID: ${escaped(read("link"))}\n\tfreq: 2412`); return 0; }
      if (!text.includes(" scan")) return 0;
      if (pids("hostapd").length > 0) { clash("a scan while we host"); return 240; }
      if (text.endsWith(" scan") && read("link") === "" && pids("wpa_supplicant").length > 0) { clash("a scan while the Wi-Fi program looks"); return 240; }
      if (text.endsWith(" scan") && existsSync(at("busy"))) return 240;
      process.stdout.write(read("seen"));
      return 0;
    }
    case "ifconfig": {
      const [part = "", address] = words;
      if (address === undefined) { if (read(`address-${part}`) !== "") console.log(`${part}\n          inet addr:${read(`address-${part}`)}`); return 0; }
      if (address === "down") rmSync(at(`address-${part}`), { force: true });
      if (/^\d/.test(address)) writeFileSync(at(`address-${part}`), address);
      return 0;
    }
    case "hostapd": case "wpa_supplicant": {
      if (pids("hostapd").length + pids("wpa_supplicant").length > 0) clash(`${program} beside another one`);
      if (words.includes("-B")) { behind(); return 0; }
      return stays(program, program === "hostapd" ? async () => {} : supplicant);
    }
    case "udhcpc": {
      if (words[0] === "stays") return stays(program, async () => {});
      for (let i = 0; i < 40; i++) {
        await Bun.sleep(100);
        if (read("proved") !== "") { behind(); return 0; }
      }
      return 1;
    }
    default: throw new Error(`${basename(program)} is no program of the radio`);
  }
}
if (import.meta.main) process.exit(await main());
