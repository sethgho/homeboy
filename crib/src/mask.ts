/** Makes something secret unreadable for the others on the home Wi-Fi, because a job goes over the air as it is. device/unmask.sh opens it. The mask comes from the key and from a new salt each time. */
import { randomBytes } from "node:crypto";
import { sign } from "./app";

export function mask(key: string, secret: string, salt = randomBytes(16).toString("hex")): { salt: string; hex: string } {
  const bytes = Buffer.from(secret);
  const out = bytes.map((byte, i) => byte ^ parseInt(sign(key, `mask\n${salt}\n${Math.floor(i / 32)}`).slice((i % 32) * 2, (i % 32) * 2 + 2), 16));
  return { salt, hex: Buffer.from(out).toString("hex") };
}
