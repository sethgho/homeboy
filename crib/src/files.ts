/** The files of the crib. The service and `bin/crib` are two programs that write them, so each file is written beside its place and then renamed: nobody reads half of one. */
import { dlopen, FFIType } from "bun:ffi";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";

// The kernel lets go of such a lock when a program ends in any way.
export const { flock } = dlopen("libc.so.6", { flock: { args: [FFIType.i32, FFIType.i32], returns: FFIType.i32 } }).symbols;

export class Files {
  private readonly known = new Map<string, { mark: string; value: unknown }>();

  constructor(readonly folder: string) { mkdirSync(folder, { recursive: true, mode: 0o700 }); }

  has(name: string): boolean { return existsSync(join(this.folder, name)); }
  drop(name: string): void { rmSync(join(this.folder, name), { force: true }); }

  read<T>(name: string, shape: z.ZodType<T, z.ZodTypeDef, unknown>): T | undefined {
    try {
      return shape.parse(JSON.parse(readFileSync(join(this.folder, name), "utf8")));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
      throw error;
    }
  }

  /** The same, for a file that an open question looks at five times in a second: it is parsed again only when it changed. Always use the same shape for one name. */
  watch<T>(name: string, shape: z.ZodType<T, z.ZodTypeDef, unknown>): T | undefined {
    const now = statSync(join(this.folder, name), { bigint: true, throwIfNoEntry: false });
    if (now === undefined) return undefined;
    const mark = `${now.ino} ${now.mtimeNs} ${now.size}`;
    const last = this.known.get(name);
    if (last?.mark === mark) return last.value as T;
    const value = this.read(name, shape);
    this.known.set(name, { mark, value });
    return value;
  }

  /** One program at a time, for what is read and then written. Two builders can deploy at the same moment. */
  alone<T>(work: () => T): T {
    const lock = openSync(join(this.folder, "lock"), "a", 0o600);
    try { flock(lock, 2); return work(); } finally { closeSync(lock); }
  }

  write(name: string, what: string | Uint8Array): void {
    const path = join(this.folder, name);
    const part = `${path}.${process.pid}.part`;
    writeFileSync(part, what, { mode: 0o600 });
    renameSync(part, path);
  }
}
