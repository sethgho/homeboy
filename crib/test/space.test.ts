/** bin/space with a false `df`. */
import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SPACE = join(import.meta.dir, "../../bin/space");

function ask(megabytes: number): { code: number | null; said: string } {
  const folder = mkdtempSync(join(tmpdir(), "space-"));
  writeFileSync(join(folder, "df"), `#!/bin/sh\necho Filesystem 1024-blocks Used Available Capacity Mounted\necho /dev/x 64000000 1 ${megabytes * 1024} 9% /\n`);
  chmodSync(join(folder, "df"), 0o755);
  const { exitCode, stderr } = Bun.spawnSync([SPACE], { env: { PATH: `${folder}:/usr/bin:/bin` } });
  return { code: exitCode, said: stderr.toString() };
}

test("a disk with place says nothing, a nearly full one warns, and a full one stops the build", () => {
  expect(ask(5120)).toEqual({ code: 0, said: "" });
  const low = ask(5119);
  expect(low.code).toBe(0);
  expect(low.said).toContain("5119 MB are free");
  const full = ask(1023);
  expect(full.code).toBe(1);
  expect(full.said).toContain("nothing was built");
});
