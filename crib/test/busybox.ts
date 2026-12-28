import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** A folder with the words that our scripts use, as the handheld has them. Set it as the PATH. */
export function busyboxTools(tools: string): void {
  mkdirSync(tools);
  const busybox = Bun.which("busybox");
  if (busybox === null) throw new Error("no busybox");
  const words = ["sh", "sha256sum", "cut", "sed", "head", "tail", "hexdump", "df", "awk", "basename", "rm", "rmdir", "mkdir", "dirname", "mv", "cp", "cmp", "chmod", "sync", "cat", "echo", "printf", "tar", "gzip", "sleep", "touch", "grep", "mkfifo", "date", "ls", "sort", "tr"];
  for (const word of words) symlinkSync(busybox, join(tools, word));
  for (const word of ["pidof", "umount"]) {
    writeFileSync(join(tools, word), "#!/bin/sh\nexit 1\n");
    chmodSync(join(tools, word), 0o755);
  }
  symlinkSync(Bun.which("curl") ?? "curl", join(tools, "curl"));
}
