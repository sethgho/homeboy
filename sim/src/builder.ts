/** Builds the Blood code, and builds it again when a file changes. */
import { existsSync, watch } from "node:fs";
import { join } from "node:path";
import type { News } from "../client/news";
import type { Builds } from "./app";

const ROOT = join(import.meta.dir, "..", "..");

/** Is it a file of our code? The compiler's store is a folder named `.blood`, and what is in it is not code. A game is a folder, so a file beside the games is no game. */
export function isCode(file: string): boolean {
  const parts = file.split("/");
  const inGame = parts[0] !== "carts" && parts[0] !== "samples" || parts.length > 2;
  return file.endsWith(".blood") && inGame && !parts.some((part) => part.startsWith("."));
}

/** What a changed file needs: a cart only itself, and everything else needs a full build, which is no name at all. */
export function needs(files: Iterable<string>): string[] {
  const names = new Set<string>();
  for (const file of files) {
    const [folder, name] = file.split("/");
    if (folder === "shell") names.add("shell");
    else if ((folder === "carts" || folder === "samples") && name !== undefined) names.add(name);
    else return [];
  }
  return [...names];
}

async function build(turn: number, names: string[]): Promise<News> {
  const start = performance.now();
  const job = Bun.spawn([join(ROOT, "bin/build"), ...names], { stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(job.stdout).text(), new Response(job.stderr).text()]);
  const ok = (await job.exited) === 0;
  return { turn, ok, ms: Math.round(performance.now() - start), text: ok ? "" : (err + out).trim() };
}

export async function watchBuilds(): Promise<Builds> {
  const ears = new Set<(news: News) => void>();
  let last = await build(1, []);
  let running = false;
  /** Changed files that no good build has yet. */
  const changed = new Set<string>();
  let again = false;
  const run = async (): Promise<void> => {
    if (running) { again = true; return; }
    running = true;
    do {
      again = false;
      // A game that is gone needs no build. If it was the broken one, a full build says that all is good again.
      const files = [...changed].filter((file) => existsSync(join(ROOT, ...file.split("/").slice(0, 2))));
      changed.clear();
      if (files.length === 0 && last.ok) continue;
      last = await build(last.turn + 1, needs(files));
      if (!last.ok) files.forEach((file) => changed.add(file));
      console.log(last.ok ? `built in ${last.ms} ms` : last.text);
      ears.forEach((hear) => hear(last));
    } while (again);
    running = false;
  };
  let wait: ReturnType<typeof setTimeout> | undefined;
  for (const folder of ["pkg", "shell", "samples", "carts"].filter((one) => existsSync(join(ROOT, one)))) {
    watch(join(ROOT, folder), { recursive: true }, (_, name) => {
      // A change can come with no name at all, and that must not stop the simulator.
      if (typeof name !== "string" || !isCode(`${folder}/${name}`)) return;
      changed.add(`${folder}/${name}`);
      clearTimeout(wait);
      wait = setTimeout(() => void run(), 40);
    });
  }
  return { last: () => last, listen: (hear) => { ears.add(hear); return () => ears.delete(hear); } };
}
