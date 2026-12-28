/**
 * The Bluetooth of a handheld, for tests: `bluetoothctl`, `dbus-send` and `aplay` as far as device/blue.sh uses them. The folder AIR has what is around:
 *   phones   JSON: the things that are near, and how each one answers
 *   known    a folder with a file `paired`, `trusted` or `on` for each address
 *   class    the folder of Linux with one folder for each connection
 *   heard    what `aplay` took out of the pipe
 *   calls    each call, one line
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const Phones = z.array(z.object({
  address: z.string(), name: z.string(), class: z.number().default(0x240418), rssi: z.number().default(-60), sink: z.boolean().default(false),
  /** `no` refuses the pairing, `gone` does not answer, `deaf` is on and has no way for sound. */
  does: z.enum(["works", "no", "gone", "deaf"]).default("works"),
}));
const air = process.env["AIR"] ?? "";
const [program = "", ...words] = process.argv.slice(2);
if (program !== "") {
  const phones = Phones.parse(JSON.parse(readFileSync(join(air, "phones"), "utf8")));
  const file = (address: string, what: string): string => join(air, "known", `${address} ${what}`);
  const is = (address: string, what: string): boolean => existsSync(file(address, what));
  const connection = join(air, "class/hci0:11");
  const off = (address: string): void => { if (is(address, "on")) { rmSync(file(address, "on")); rmSync(connection, { recursive: true, force: true }); } };
  appendFileSync(join(air, "calls"), `${[program, ...words].join(" ")}\n`);
  if (program === "dbus-send") {
    // As dbus-send prints it, with what else stands there: an adapter, and a list of services.
    const pair = (name: string, value: string): string => `            dict entry(\n               string "${name}"\n               variant                   ${value}\n            )\n`;
    const all = phones.map((one) => `   dict entry(\n      object path "/org/bluez/hci0/dev_${one.address.replaceAll(":", "_")}"\n      array [\n         string "org.bluez.Device1"\n         array [\n`
      + pair("Address", `string "${one.address}"`) + (one.name === "" ? "" : pair("Name", `string "${one.name}"`)) + pair("Alias", `string "${one.name === "" ? one.address : one.name}"`) + pair("Class", `uint32 ${one.class}`)
      + pair("Paired", `boolean ${is(one.address, "paired")}`) + (one.does === "gone" ? "" : pair("RSSI", `int16 ${one.rssi}`)) + pair("Connected", `boolean ${is(one.address, "on")}`)
      + pair("UUIDs", `array [\n                     string "0000110e-0000-1000-8000-00805f9b34fb"\n${one.sink ? "                     string \"0000110b-0000-1000-8000-00805f9b34fb\"\n" : ""}                  ]`) + pair("Adapter", "object path \"/org/bluez/hci0\"") + "         ]\n      ]\n   )\n").join("");
    process.stdout.write(`method return time=1.0 sender=:1.2\n   array [\n   dict entry(\n      object path "/org/bluez/hci0"\n      array [\n         string "org.bluez.Adapter1"\n${pair("Name", "string \"BlueZ 5.54\"")}      ]\n   )\n${all}   ]\n`);
  } else if (program === "aplay") {
    const address = words.join(" ").match(/DEV=([0-9A-F:]{17})/)?.[1] ?? "";
    if (!is(address, "on") || phones.find((one) => one.address === address)?.does === "deaf") process.exit(1);
    let heard = 0;
    // It ends when the headphones are gone, as the real one does.
    setInterval(() => { if (!is(address, "on")) process.exit(1); }, 50);
    for await (const piece of process.stdin) { heard += (piece as Buffer).length; writeFileSync(join(air, "heard"), String(heard)); }
  } else {
    const [, , what = "", address = ""] = words;
    const phone = phones.find((one) => one.address === address);
    mkdirSync(join(air, "known"), { recursive: true });
    if (what === "scan") { writeFileSync(join(air, "scans"), String(process.pid)); await Bun.sleep(Number(words[1]) * 1000); }
    else if (phone === undefined) console.log(`Device ${address} not available`);
    else if (what === "pair") {
      if (phone.does === "gone") console.log("Failed to pair: org.bluez.Error.ConnectionAttemptFailed");
      else if (phone.does === "no") console.log("Failed to pair: org.bluez.Error.AuthenticationFailed");
      else { writeFileSync(file(address, "paired"), ""); console.log("Pairing successful"); }
    } else if (what === "trust") writeFileSync(file(address, "trusted"), "");
    else if (what === "connect") {
      if (phone.does === "gone") console.log("Failed to connect: org.bluez.Error.Failed");
      else { writeFileSync(file(address, "on"), ""); mkdirSync(connection, { recursive: true }); console.log("Connection successful"); }
    } else if (what === "disconnect") off(address);
    else if (what === "remove") { off(address); rmSync(file(address, "paired"), { force: true }); }
  }
}
