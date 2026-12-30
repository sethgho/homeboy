/** The simulator's web service: the page, the built programs, and a line that tells the page when a new build is there. */
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { News } from "../client/news";

const ROOT = join(import.meta.dir, "..", "..");
const CART = /^[a-z0-9-]+\.cart$/;
/** What the workshop made for the games of the graphics chip: bin/deep CART pack. It is too large for git, so git has only its sum. */
const PACKS = join(process.env.CHIP ?? join(homedir(), ".local/state/homeboy-chip"), "packs");

async function sumOf(name: string): Promise<string | undefined> {
  for (const place of ["carts", "samples", "lab"]) for (const folder of ["deep", "art"]) {
    const file = Bun.file(join(ROOT, place, name, folder, "pack.sum"));
    if (await file.exists()) return (await file.text()).trim();
  }
  return undefined;
}

export type Builds = { last: () => News; listen: (hear: (news: News) => void) => () => void };

async function script(): Promise<string> {
  const made = await Bun.build({ entrypoints: [join(ROOT, "sim/client/app.ts")], target: "browser" });
  const [out] = made.outputs;
  if (!made.success || out === undefined) throw new Error(made.logs.join("\n"));
  return out.text();
}

/** `only` is for the checks: the carts that the page gets, whatever else is in the folder. */
export function makeApp(builds: Builds, only?: readonly string[]): Hono {
  const app = new Hono();
  app.use(async (c, next) => { await next(); if (!c.res.headers.has("ETag")) c.header("Cache-Control", "no-store"); });
  app.get("/", () => new Response(Bun.file(join(ROOT, "sim/client/index.html"))));
  app.get("/style.css", () => new Response(Bun.file(join(ROOT, "sim/client/style.css"))));
  app.get("/app.js", async (c) => c.body(await script(), 200, { "Content-Type": "text/javascript" }));
  for (const name of ["shell.wasm", "glass.wasm", "lens.wasm"]) app.get(`/${name}`, () => new Response(Bun.file(join(ROOT, "build", name))));
  app.get("/carts", async (c) => c.json((await readdir(join(ROOT, "build/carts"))).filter((name) => CART.test(name) && (only === undefined || only.includes(name.slice(0, -5)))).sort()));
  app.get("/carts/:name", (c) => {
    const name = c.req.param("name");
    return CART.test(name) ? new Response(Bun.file(join(ROOT, "build/carts", name))) : c.notFound();
  });
  // A pack has up to 50 MB, so a page keeps it until its sum is another one.
  app.get("/packs/:name", async (c) => {
    const name = c.req.param("name");
    const sum = /^[a-z0-9-]+$/.test(name) ? await sumOf(name) : undefined;
    const file = Bun.file(join(PACKS, `${name}-${sum}`));
    if (sum === undefined || !/^[0-9a-f]{64}$/.test(sum) || !(await file.exists())) return c.text(`the pack of ${name} is not here: bin/deep ${name} pack`, 404);
    const headers = { "ETag": `"${sum}"`, "Cache-Control": "no-cache" };
    return c.req.header("If-None-Match") === headers.ETag ? new Response(null, { status: 304, headers }) : new Response(file, { headers });
  });
  app.get("/news", (c) => streamSSE(c, async (stream) => {
    const say = (news: News): Promise<void> => stream.writeSSE({ data: JSON.stringify(news) });
    await say(builds.last());
    const stop = builds.listen((news) => void say(news));
    stream.onAbort(stop);
    while (!stream.aborted) { await stream.sleep(15000); await stream.writeSSE({ event: "beat", data: "" }); }
  }));
  return app;
}
