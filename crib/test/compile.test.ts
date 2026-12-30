/** bin/compile/blood: at most three compilers at one time, and each one says how it ended. */
import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const at = mkdtempSync(join(tmpdir(), "slots-"));
afterAll(() => rmSync(at, { recursive: true, force: true }));
const real = join(at, "real"), log = join(at, "log");
// It says when it begins and ends. `bad` ends with 7, and `stays` leaves something running.
writeFileSync(real, `#!/bin/sh\ncase $2 in bad) exit 7 ;; stays) sleep 5 & exit 0 ;; esac\necho + >> ${log}; sleep 0.5; echo - >> ${log}\n`);
chmodSync(real, 0o755);
const { HOMEBOY_COMPILES: _, ...env } = process.env;
const blood = (...words: string[]): Promise<number> => Bun.spawn([join(import.meta.dir, "../../bin/compile/blood"), ...words], { env: { ...env, BLOOD_REAL: real, BLOOD_PLACES: join(at, "places") }, stdout: "ignore", stderr: "ignore" }).exited;

test("no more than three compilers run at one time, and all of them have their turn", async () => {
  expect(await Promise.all(Array.from({ length: 7 }, () => blood("build", "x")))).toEqual(Array(7).fill(0));
  let now = 0, most = 0, all = 0;
  for (const one of readFileSync(log, "utf8").trim().split("\n")) { if (one === "+") { now++; all++; } else now--; most = Math.max(most, now); }
  expect({ now, all }).toEqual({ now: 0, all: 7 });
  expect(most).toBeLessThanOrEqual(3);
  expect(most).toBeGreaterThan(1);
});

test("the end of the compiler comes through, and what it leaves running keeps no place", async () => {
  expect(await blood("build", "bad")).toBe(7);
  for (let i = 0; i < 3; i++) expect(await blood("test", "stays")).toBe(0);
  const from = Date.now();
  expect(await blood("check", "bad")).toBe(7);
  expect(Date.now() - from).toBeLessThan(3000);
});
