/** The Bluetooth of a simulated handheld: a list of headphones that are not there, for the page of the menu. It answers as device/blue.sh does. No sound goes to them. */
type Phone = { address: string; name: string; strength: number; paired: boolean; /** What it says when he wants to join it. */ says: "on" | "gone" | "no" };

const hex = (text: string): string => [...new TextEncoder().encode(text)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
/** So long a pairing takes here, in milliseconds. */
const TAKES = 2500;

export class Blue {
  private readonly phones: Phone[] = [
    { address: "02:00:00:00:00:01", name: "Red Studio", strength: 88, paired: false, says: "on" },
    { address: "02:00:00:00:00:02", name: "Kitchen Speaker", strength: 74, paired: false, says: "on" },
    { address: "02:00:00:00:00:03", name: "Shy Buds", strength: 41, paired: false, says: "no" },
    { address: "02:00:00:00:00:04", name: "Old Headset", strength: 0, paired: true, says: "gone" },
  ];
  private on: Phone | undefined;
  private opened = 0;
  private answer: { at: number; text: string; does: () => void } | undefined;
  private told = "";

  /** What the page asked: `<number> join|leave|forget <address>`. */
  ask(now: number, line: string): void {
    const [number = "", what = "", address = ""] = line.trim().split(" ");
    const phone = this.phones.find((one) => one.address === address);
    this.told = `${number} joins\n`;
    if (phone === undefined) this.told = `${number} gone\n`;
    else if (what === "join") this.answer = { at: now + TAKES, text: `${number} ${phone.says}\n`, does: () => { if (phone.says === "on") { phone.paired = true; this.on = phone; } } };
    else this.answer = { at: now + 400, text: `${number} ${what === "leave" ? "left" : "forgot"}\n`, does: () => { if (this.on === phone) this.on = undefined; if (what === "forget") phone.paired = false; } };
  }

  /** What the page must hear now: what has the sound, what is near, and the last answer. */
  look(now: number, wants: number): { on: string; near: string | undefined; told: string } {
    if (this.answer !== undefined && now >= this.answer.at) { this.answer.does(); this.told = this.answer.text; this.answer = undefined; }
    if (wants === 0) this.opened = now;
    // The radio needs a moment for its first look.
    const near = wants === 0 || now - this.opened < 1500 ? undefined
      : this.phones.filter((one) => one.paired || one.strength > 0).map((one) => `${one.address} ${one.strength} ${one.paired ? "m" : "-"} ${hex(one.name)}\n`).join("");
    return { on: this.on === undefined ? "" : `${this.on.address} ${hex(this.on.name)}\n`, near, told: this.told };
  }
}
