/** Builds the Blood code, and builds it again when a file changes. */
import { existsSync, watch } from "node:fs";
import { join } from "node:path";
import type { News } from "../client/news";
import type { Builds } from "./app";

const ROOT = join(import.meta.dir, "..", "..");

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
      const files = [...changed];
      changed.clear();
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
      if (typeof name !== "string" || !name.endsWith(".blood")) return;
      changed.add(`${folder}/${name}`);
      clearTimeout(wait);
      wait = setTimeout(() => void run(), 40);
    });
  }
  return { last: () => last, listen: (hear) => { ears.add(hear); return () => ears.delete(hear); } };
}
