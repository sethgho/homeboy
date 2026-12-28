/** The simulator's web service: the page, the built programs, and a line that tells the page when a new build is there. */
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { News } from "../client/news";

const ROOT = join(import.meta.dir, "..", "..");
const CART = /^[a-z0-9-]+\.cart$/;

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
  app.use(async (c, next) => { await next(); c.header("Cache-Control", "no-store"); });
  app.get("/", () => new Response(Bun.file(join(ROOT, "sim/client/index.html"))));
  app.get("/style.css", () => new Response(Bun.file(join(ROOT, "sim/client/style.css"))));
  app.get("/app.js", async (c) => c.body(await script(), 200, { "Content-Type": "text/javascript" }));
  for (const name of ["shell.wasm", "glass.wasm"]) app.get(`/${name}`, () => new Response(Bun.file(join(ROOT, "build", name))));
  app.get("/carts", async (c) => c.json((await readdir(join(ROOT, "build/carts"))).filter((name) => CART.test(name) && (only === undefined || only.includes(name.slice(0, -5)))).sort()));
  app.get("/carts/:name", (c) => {
    const name = c.req.param("name");
    return CART.test(name) ? new Response(Bun.file(join(ROOT, "build/carts", name))) : c.notFound();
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
