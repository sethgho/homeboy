/** What a handheld asks the crib. Both sides sign with the key, because a handheld runs a cart as a program. The clock of a handheld is wrong after a start, so there is no TLS and no time in what is signed. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { arrive } from "./games";
import { states } from "./state";
import { type Cost, Handheld, Hash, type News, type Store, TalkName, Title } from "./store";
import type { Line, Place, Talk } from "./talk";

export const sign = (key: string, text: string): string => createHmac("sha256", key).update(text).digest("hex");
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** A handheld with a strange version must still get in, because a visit is how it gets a good one. */
const Version = Hash.optional().catch(undefined);
/** The text of a handheld: one fact on each line, a word and its values. */
const Ask = z.object({ number: Handheld, nonce: z.string().regex(/^[0-9a-f]{32}$/), battery: z.coerce.number().int(), free: z.coerce.number().int(), programs: Version, bad: Version, ready: Version, labels: z.string().regex(/^(none|[0-9a-f]{64})$/).optional().catch(undefined), batch: z.string().regex(/^[0-9a-f]{16}$/).optional().catch(undefined) });
/** Why a file did not come, in the word of visit.sh. */
const WHY: Record<string, string> = { net: "it did not come over the Wi-Fi", sum: "it came damaged", card: "the card has no room for it" };
const Count = z.coerce.number().int().min(0);
/** Newer programs of a handheld say the version too. */
const Shelved = z.tuple([Hash, z.string().max(40)]).rest(Count);
const Played = z.tuple([Title, Count, Count, Count, Count, Count]);

function read(text: string): { ask: z.infer<typeof Ask>; has: News["has"]; gone: string[]; failed: { hash: string; why: string }[]; played: { title: string; cost: Cost }[] } {
  const lines = text.trim().split("\n").map((line) => line.split(" "));
  const all = (what: string): string[][] => lines.filter(([word]) => word === what).map(([, ...values]) => values);
  const ask = Ask.parse(Object.fromEntries(lines.map(([word, value]) => [word, value])));
  // One line that nobody can read must not stop a visit: it is the only way in for a repair.
  const has = all("has").flatMap((values) => {
    const line = Shelved.safeParse(values);
    if (!line.success) return [];
    const [hash, title, version] = line.data;
    return [{ hash, title, version: version || undefined }];
  });
  const gone = all("gone").flatMap(([title]) => Title.safeParse(title).data ?? []);
  const failed = all("failed").flatMap(([hash, why = ""]) => Hash.safeParse(hash).success ? [{ hash: Hash.parse(hash), why: WHY[why] ?? "nobody knows why" }] : []);
  const played = all("played").flatMap((values) => {
    const line = Played.safeParse(values);
    if (!line.success) return [];
    const [title, version, pictures, late, mean, most] = line.data;
    return [{ title, cost: { version, pictures, late, mean, most } }];
  });
  return { ask, has, gone, failed, played };
}

const Hex = z.string().regex(/^([0-9a-f]{2})*$/).transform((hex) => Buffer.from(hex, "hex").toString("utf8"));
const Id = z.coerce.number().int().min(0);
/** What the talk of a handheld says: what it has heard in each talk, which ones it shows as busy, what the player says, and how a job ended. */
const Said = z.object({
  number: Handheld, nonce: z.string().regex(/^[0-9a-f]{32}$/), form: z.literal("2"), wait: Id.max(30),
  heard: z.array(z.tuple([TalkName, Id])), busy: z.array(TalkName),
  say: z.tuple([z.string().regex(/^[0-9a-z-]{1,40}$/), TalkName, Hex]).optional(),
  did: z.tuple([Id, z.coerce.number().int(), Hex]).optional(),
});

function readTalk(text: string): z.infer<typeof Said> {
  const facts = text.trim().split("\n").map((line) => line.split(" "));
  const all = (word: string): string[][] => facts.filter(([first]) => first === word).map(([, ...values]) => values);
  const one = (word: string): string[] | undefined => all(word)[0];
  const [heard, say, did] = [all("heard"), one("say"), one("did")];
  return Said.parse({
    number: one("number")?.[0], nonce: one("nonce")?.[0], form: one("form")?.[0], wait: one("wait")?.[0], busy: all("busy").map(([talk]) => talk),
    heard,
    say: say === undefined ? undefined : [say[0], say[1], say[2] ?? ""],
    did: did === undefined ? undefined : [did[0], did[1], did[2] ?? ""],
  });
}
const hex = (text: string): string => Buffer.from(text).toString("hex");

/** A handheld that still does not have all is called again after this time, then after two times as long, and so on to the longest. */
const [VISIT_AGAIN, LONGEST] = [60_000, 30 * 60_000];

/** `tell` brings what a player says to an agent, and `busy` is true while that one works. `hears` gets each handheld that asks. */
export type Ears = { hears?: (who: Handheld) => void; clock?: () => number; talk: Talk; tell: (who: Handheld, place: Place, text: string) => Promise<void>; busy: (place: Place) => boolean };

export function makeApp(store: Store, { talk, tell, busy, hears, clock = Date.now }: Ears): Hono {
  const app = new Hono();
  const called = new Map<Handheld, { what: string; at: number; times: number }>();
  /** Those that came back after a silence, until they are called or need nothing. */
  const back = new Set<Handheld>();
  /** True when a handheld must come for a visit now: it does not have all that is on its lists. One that comes back after a silence is called at once, because it slept, or our programs began again there. */
  const calls = (who: Handheld): boolean => {
    const last = called.get(who);
    const games = states(store, who).filter(({ is }) => is === "waits" || is === "failed" || (is === "ready" && back.has(who))).map(({ wanted }) => wanted.hash);
    const what = [...games, store.misses(who) ?? []].flat().join(" ");
    const same = last?.what === what;
    if (what === "") { back.delete(who); return false; }
    const isBack = back.has(who);
    // A Wi-Fi that comes and goes does not call each time.
    if (same && clock() - last.at < (isBack ? VISIT_AGAIN : Math.min(VISIT_AGAIN * 2 ** (last.times - 1), LONGEST))) return false;
    back.delete(who);
    called.set(who, { what, at: clock(), times: same && !isBack ? last.times + 1 : 1 });
    return true;
  };

  app.post("/visit", bodyLimit({ maxSize: 16_384 }), async (c) => {
    const text = await c.req.text();
    const key = store.key();
    if (!same(c.req.header("x-sign") ?? "", sign(key, `ask\n${text}`))) return c.text("the sign is wrong\n", 403);
    const { ask, has, gone, failed, played } = read(text);
    for (const title of gone) store.drop(ask.number, title);
    arrive(store, talk, ask.number, has);
    store.tell(ask.number, { at: new Date().toISOString(), battery: ask.battery, free: ask.free, has, programs: ask.programs, bad: ask.bad, ready: ask.ready, labels: ask.labels, failed });
    if (ask.batch !== undefined) store.played(ask.number, ask.batch, played);
    const version = store.version(ask.number);
    const update = version === undefined ? "" : `programs ${version.hash} ${version.size}\n`;
    const list = update + store.shelf(ask.number).map((cart) => `${cart.hash} ${cart.size} ${cart.title}\n`).join("")
      // An older program of a handheld passes over these lines.
      + store.labels(ask.number)
      + store.older(ask.number).map((cart) => `older ${cart.hash} ${cart.size} ${cart.title}-${cart.version}\n`).join("");
    // The nonce of this visit is in the sign, so that an old answer is of no use.
    return c.text(`${sign(key, `answer\n${ask.nonce}\n${list}`)}\n${list}`);
  });

  /** One question stays open until there is something new, so an answer is on the screen at once. */
  app.post("/talk", bodyLimit({ maxSize: 4 << 20 }), async (c) => {
    const text = await c.req.text();
    const key = store.key();
    if (!same(c.req.header("x-sign") ?? "", sign(key, `talk\n${text}`))) return c.text("the sign is wrong\n", 403);
    const said = readTalk(text);
    const who = said.number;
    hears?.(who);
    // Its first question after a silence does not wait, and it says nothing.
    if (said.wait === 0 && said.say === undefined) back.add(who);
    const heard = new Map(said.heard);
    /** Where a talk of this handheld is: its own one with Homeboy, or the one of a game. */
    const place = (name: string): Place => name === "HOMEBOY" ? who : Title.parse(name);
    if (said.did !== undefined) talk.finish(who, said.did[0], { code: said.did[1], out: said.did[2] });
    if (said.say !== undefined) {
      const [name, where, words] = said.say;
      const there = place(where);
      const line = talk.add(there, who, words, name);
      // Words with no answer are not lost: waits.ts sees them in the talk.
      if (line !== undefined) tell(who, there, line.text).catch(console.error);
    }
    const from = (line: Line): string => line.from === who ? "me" : line.from === "1" || line.from === "2" ? "friend" : line.from;
    const news = (): string => {
      const late = (name: string, most: number): Line[] => talk.lines(place(name)).filter((line) => line.id > (heard.get(name) ?? 0)).slice(-most);
      const names = ["HOMEBOY", ...store.games(who)];
      const works = names.filter((name) => busy(place(name)));
      return [
        ...names.flatMap((name) => late(name, 40).map((line) => `line ${line.id} ${name} ${from(line)} ${hex(line.text)}\n`)),
        ...works.filter((name) => !said.busy.includes(name)).map((name) => `busy ${name}\n`),
        ...said.busy.filter((name) => !works.includes(name)).map((name) => `rests ${name}\n`),
      ].join("");
    };
    const until = Date.now() + said.wait * 1000;
    let answer = "";
    while (true) {
      const job = said.wait > 0 ? talk.job(who) : undefined;
      answer = news() + (job === undefined ? "" : `job ${job.id} ${hex(job.script)}\n`) + (said.wait > 0 && calls(who) ? "visit\n" : "");
      if (answer !== "" || Date.now() >= until || c.req.raw.signal.aborted) break;
      await Bun.sleep(200);
    }
    return c.text(`${sign(key, `heard\n${said.nonce}\n${answer}`)}\n${answer}`);
  });

  /** No sign: the name of a cart is its hash, and only a signed list has it. */
  app.get("/carts/:hash", (c) => {
    const hash = Hash.safeParse(c.req.param("hash"));
    const path = hash.success ? store.cart(hash.data) : undefined;
    return path === undefined ? c.text("no such cart\n", 404) : new Response(Bun.file(path));
  });

  app.post("/key/:ticket", (c) => {
    return store.redeem(c.req.param("ticket")) ? c.text(`${store.key()}\n`) : c.text("no such ticket\n", 403);
  });

  app.post("/wifi/:ticket", (c) => {
    const wifi = store.wifi();
    if (wifi === undefined) return c.text("the crib does not know the home Wi-Fi\n", 404);
    return store.redeem(c.req.param("ticket")) ? c.text(wifi) : c.text("no such ticket\n", 403);
  });

  app.onError((error, c) => {
    if (!(error instanceof z.ZodError)) console.error(error);
    return c.text("not a visit\n", 400);
  });
  return app;
}
