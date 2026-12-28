import { z } from "zod";
import { makeApp } from "./app";
import { Builders } from "./builders";
import { Deploys } from "./deploys";
import { Health, overLogin } from "./health";
import { makePage } from "./page";
import { type Handheld, Store } from "./store";
import { Talk } from "./talk";
import { Waits } from "./waits";

const env = z.object({ PORT: z.coerce.number().int().min(0).max(65535).default(8840), HEALTH_PORT: z.coerce.number().int().min(0).max(65535).default(8842) }).parse(process.env);
const store = new Store();
const builders = new Builders(store);
const talk = new Talk(store.folder);
const waits = new Waits(store, talk, builders);
const heard = new Map<Handheld, number>();
const app = makeApp(store, { talk, hears: (who) => heard.set(who, Date.now()), tell: (who, place, text) => waits.fromPlayer(who, place, text), busy: (place) => builders.busy(place) });
const server = Bun.serve({ port: env.PORT, hostname: "0.0.0.0", idleTimeout: 60, fetch: app.fetch });
console.log(`the crib listens on ${server.port}`);
void builders.again(talk, (who, place, text) => waits.fromPlayer(who, place, text));
void waits.watch();
void builders.watch();
void new Deploys(store, (title) => builders.hasBuilder(title), (title, text) => builders.fromCrib(title, text)).watch();
const ask = overLogin(store.folder);
if (ask !== undefined) {
  const health = new Health(store, ask, (message) => builders.toHomeboy(message), Date.now, (who) => heard.get(who) ?? 0);
  // Only for this machine: a handheld and the home Wi-Fi reach the other port and not this one.
  Bun.serve({ port: env.HEALTH_PORT, hostname: "127.0.0.1", fetch: makePage(store, health).fetch });
  void health.watch();
}
