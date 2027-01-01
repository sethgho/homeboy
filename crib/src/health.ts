/** How the two handhelds are. Every five minutes the service reads both over the login that only the server has, keeps what it read, and tells Homeboy about a fault one time. docs/health.md has all of it. */
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { OPERATOR, PLAYERS } from "./home";
import { states } from "./state";
import { Handheld, Hash, type Store, Title } from "./store";

export const EVERY = 5 * 60_000;
const DAY = 24 * 3600_000;
/** How long a reading stays. */
const KEEP = 90 * DAY;

const Count = z.coerce.number().int().min(0);
const Flag = z.literal("1").transform(() => true).optional();
const Facts = z.object({
  boot: z.string().max(40), up: Count,
  battery: Count.max(100).optional(), power: z.string().max(20).optional(), cell: z.string().max(40).optional(),
  heat: z.coerce.number().int().optional(), memory: Count.optional(), card: Count.optional(), mounted: z.enum(["rw", "ro"]).optional(),
  programs: Hash.optional(), bad: Hash.optional(), trial: Flag, unheard: Flag,
  hall: z.string().regex(/^(chip|painted [a-z ]{1,30})$/).optional(),
  way: z.enum(["home", "link"]).optional(), talk: Flag, net: Flag, menu: Flag, broke: Count.default(0), hung: Count.default(0), radio: Count.default(0), game: Title.optional(),
});
/** For each start: ms, programs made, programs that were there, pictures at the end or `-`, the title or `-`, and its version or 0. */
const Starts = z.array(z.tuple([Count, Count, Count, z.union([z.literal("-"), Count]), z.union([z.literal("-"), Title]), Count])).max(6);
const Seconds = z.array(z.tuple([z.coerce.number(), z.coerce.number(), Count]));
const Faults = z.tuple([Count, Count, Count]);
/** What one look at a handheld found. A time of a picture is in milliseconds, and `late` counts the pictures of `seconds` seconds. */
export type Reading = Omit<z.infer<typeof Facts>, "heat"> & {
  /** Of the game that ran. */
  version?: number;
  /** The last games on the graphics chip that started since our menu did, the newest last. Without `pictures` it goes on, or it was killed. With 0 `ms` no picture came. Without `game` our menu did not say which one it was. */
  starts?: { ms: number; made: number; there: number; pictures?: number; game?: string; version?: number }[];
  heat?: number; faults: { card: number; kernel: number; memory: number }; pictures?: { mean: number; most: number; late: number; seconds: number };
};

/** Throws when the text is not whole. */
export function readProbe(text: string): Reading {
  const lines = text.trim().split("\n").map((line) => { const at = line.indexOf(" "); return at < 0 ? [line, ""] as const : [line.slice(0, at), line.slice(at + 1)] as const; });
  if (lines.at(-1)?.[0] !== "end") throw new Error("the reading is not whole");
  const { heat, ...facts } = Facts.parse(Object.fromEntries(lines));
  const [card, kernel, memory] = Faults.parse(lines.find(([word]) => word === "faults")?.[1].split(" "));
  const cost = Seconds.parse(lines.filter(([word]) => word === "cost").map(([, values]) => values.split(" ")));
  // It is only to be seen, and two lines of the log that ran into each other must not cost the whole reading.
  const starts = Starts.safeParse((lines.find(([word]) => word === "starts")?.[1] ?? "").split(" ").filter(Boolean).map((one) => one.split("/"))).data ?? [];
  return {
    ...facts,
    ...(starts.length === 0 ? {} : { starts: starts.map(([ms, made, there, pictures, game, version]) => ({ ms, made, there, ...(pictures === "-" ? {} : { pictures }), ...(game === "-" ? {} : { game }), ...(version === 0 ? {} : { version }) })) }),
    // A sensor of this kernel can say degrees or thousandths of one.
    ...(heat === undefined ? {} : { heat: Math.round(heat > 1000 ? heat / 1000 : heat) }),
    faults: { card, kernel, memory },
    ...(cost.length === 0 ? {} : { pictures: {
      mean: cost.reduce((sum, [mean]) => sum + mean, 0) / cost.length, most: Math.max(...cost.map(([, most]) => most)),
      late: cost.reduce((sum, [, , late]) => sum + late, 0), seconds: cost.length,
    } }),
  };
}

/** A fault. It counts when it was there in `looks` looks after each other, so that a menu that just starts is no fault. */
export type Fault = { kind: string; text: string; looks: number };
export function faultsOf(now: Reading, wanted?: string): Fault[] {
  const found: Fault[] = [];
  const when = (is: boolean, kind: string, looks: number, text: string): void => { if (is) found.push({ kind, looks, text }); };
  when(now.mounted !== "rw", "card", 1, now.mounted === "ro" ? "The card can only be read. The system does this when the card has a fault. Scores and new games are not kept." : "The card is not there.");
  when(now.faults.card > 0, "card-errors", 1, `The kernel counted ${now.faults.card} errors of the card since the start.`);
  when(now.faults.kernel > 0, "kernel", 1, "The kernel had a fault since the start.");
  when(now.faults.memory > 0, "memory-full", 1, "The memory was full, and the kernel ended a program.");
  when(now.bad !== undefined, "version", 1, `Version ${now.bad?.slice(0, 8)} of our programs did not work, and the one before it is back.`);
  when(now.menu !== true, "menu", 2, "Our menu does not run.");
  when(now.broke > 0, "menu-broke", 1, `Our menu broke ${now.broke} times since the start, and began again.`);
  when(now.hall?.startsWith("painted") === true, "hall-painted", 2, `The menu is painted and does not come from the graphics chip: ${now.hall?.slice(8)}.`);
  when(now.hung > 0, "game-hung", 1, `A game stood still ${now.hung} times since the start, and the menu ended it.`);
  when(now.radio > 0, "radio-hung", 1, `The Wi-Fi chip stopped sending: ${now.radio} waits of 15 seconds in the last ten minutes. A game for two ends then.`);
  when(now.talk !== true && now.way === "home", "talk", 3, "It is on a Wi-Fi and has no contact with the crib, so a player cannot talk to Homeboy.");
  when(now.net !== true, "net", 2, "Tailscale does not run. We cannot reach it away from home.");
  when(wanted !== undefined && now.programs !== wanted && now.bad !== wanted, "old-version", 288, "It has an old version of our programs since a day of looks.");
  when((now.pictures?.late ?? 0) >= 3, "late", 3, `${now.game ?? "The menu"} shows late pictures: ${now.pictures?.late} in ${now.pictures?.seconds} seconds.`);
  when((now.card ?? Infinity) < 2 * 1024 * 1024, "card-full", 1, `The card has only ${Math.round((now.card ?? 0) / 1024)} MB free.`);
  when((now.memory ?? Infinity) < 60 * 1024, "memory", 3, `Only ${Math.round((now.memory ?? 0) / 1024)} MB of memory are free.`);
  when((now.heat ?? 0) >= 90, "heat", 2, `The processor has ${now.heat} degrees.`);
  when(now.cell !== undefined && !["Good", "Unknown"].includes(now.cell), "cell", 2, `The battery says: ${now.cell}.`);
  return found;
}

export type Kept = { at: number; reading: Reading };
export type Trouble = { who: Handheld; kind: string; text: string; since: number; until: number | null; told: number | null };
export type Drawn = { game: string; version?: number; looks: number; mean: number; most: number; late: number; seconds: number };
/** Undefined when it does not answer: it is off, it sleeps, or it is on no Wi-Fi. */
export type Ask = (who: Handheld) => Promise<{ text: string; place: "home" | "away" } | undefined>;

export class Health {
  private readonly data: Database;
  /** When the last round was over. */
  round: number | undefined;

  constructor(private readonly store: Store, private readonly ask: Ask, private readonly tell: (message: string) => Promise<unknown>, private readonly clock = Date.now, private readonly talked: (who: Handheld) => number = () => 0) {
    this.data = new Database(join(store.folder, "health.sqlite"), { create: true });
    this.data.run("PRAGMA journal_mode = WAL");
    this.data.run("PRAGMA busy_timeout = 3000");
    this.data.run("CREATE TABLE IF NOT EXISTS reading (who TEXT NOT NULL, at INTEGER NOT NULL, place TEXT NOT NULL, what TEXT NOT NULL, PRIMARY KEY (who, at)) WITHOUT ROWID");
    this.data.run("CREATE TABLE IF NOT EXISTS trouble (id INTEGER PRIMARY KEY, who TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, looks INTEGER NOT NULL, needs INTEGER NOT NULL, since INTEGER NOT NULL, until INTEGER, told INTEGER)");
    this.data.run("CREATE TABLE IF NOT EXISTS round (one INTEGER PRIMARY KEY CHECK (one = 1), at INTEGER NOT NULL)");
    this.round = z.object({ at: z.number() }).nullable().parse(this.data.query("SELECT at FROM round").get())?.at;
  }

  close(): void { this.data.close(); }

  last(who: Handheld): (Kept & { place: string }) | undefined {
    const row = z.object({ at: z.number(), place: z.string(), what: z.string() }).nullable().parse(this.data.query("SELECT at, place, what FROM reading WHERE who = ? ORDER BY at DESC LIMIT 1").get(who));
    return row === null ? undefined : { at: row.at, place: row.place, reading: JSON.parse(row.what) as Reading };
  }

  since(who: Handheld, from: number): Kept[] {
    return z.array(z.object({ at: z.number(), what: z.string() })).parse(this.data.query("SELECT at, what FROM reading WHERE who = ? AND at >= ? ORDER BY at").all(who, from))
      .map(({ at, what }) => ({ at, reading: JSON.parse(what) as Reading }));
  }

  /** The faults that count: the ones that are there now, and with `from` also the ones that ended after it. */
  troubles(from = Infinity): Trouble[] {
    return z.array(z.object({ who: Handheld, kind: z.string(), text: z.string(), since: z.number(), until: z.number().nullable(), told: z.number().nullable() }))
      .parse(this.data.query("SELECT who, kind, text, since, until, told FROM trouble WHERE looks >= needs AND (until IS NULL OR until >= ?) ORDER BY until IS NOT NULL, since DESC").all(from === Infinity ? Number.MAX_SAFE_INTEGER : from));
  }

  private version(who: Handheld, game: string): number | undefined { return states(this.store, who).find(({ title }) => title === game)?.has?.version; }

  /** What each game costs, the hardest first, and our menu. Only the versions that are there now count. It says nothing about when somebody played. */
  drawn(who: Handheld, from: number): Drawn[] {
    const all = new Map<string, Drawn>();
    const ours = this.last(who)?.reading.programs;
    const versions = new Map(states(this.store, who).map(({ title, has }) => [title, has?.version]));
    for (const { reading: { game: title, version, programs, pictures } } of this.since(who, from)) {
      if (pictures === undefined || (title === undefined ? programs !== ours : version !== versions.get(title))) continue;
      const game = title ?? "The menu";
      const one = all.get(game) ?? { game, looks: 0, mean: 0, most: 0, late: 0, seconds: 0 };
      all.set(game, { game, version, looks: one.looks + 1, mean: (one.mean * one.looks + pictures.mean) / (one.looks + 1), most: Math.max(one.most, pictures.most), late: one.late + pictures.late, seconds: one.seconds + pictures.seconds });
    }
    return [...all.values()].sort((a, b) => b.mean - a.mean);
  }

  /** One look at both, and then one message to Homeboy when there is something new. */
  async look(): Promise<void> {
    await Promise.all(Handheld.options.map((who) => this.one(who)));
    this.data.query("DELETE FROM reading WHERE at < ?").run(this.clock() - KEEP);
    this.data.query("DELETE FROM trouble WHERE until < ?").run(this.clock() - KEEP);
    const news = this.troubles().filter(({ told }) => told === null);
    if (news.length > 0) {
      const lines = news.map(({ who, text }) => `- Handheld ${who}: ${text}`).join("\n");
      try {
        await this.tell(`[from the crib, which looks at both handhelds every five minutes. Nobody wrote this.]\n${lines}\n[docs/health.md says what each one means and who mends it. \`bin/crib health\` has all numbers. Tell ${OPERATOR} only what needs ${OPERATOR}.]`);
        for (const { who, kind } of news) this.data.query("UPDATE trouble SET told = ? WHERE who = ? AND kind = ? AND until IS NULL").run(this.clock(), who, kind);
      } catch (error) { console.error("Homeboy did not get the faults, and the next round tells them again:", error); }
    }
    this.round = this.clock();
    this.data.query("INSERT INTO round VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET at = excluded.at").run(this.round);
  }

  private async one(who: Handheld): Promise<void> {
    const answer = await this.ask(who).catch((error: unknown) => { console.error(error); return undefined; });
    const now = this.clock();
    if (answer === undefined) {
      const seen = this.last(who)?.at ?? (Date.parse(this.store.news(who)?.at ?? "") || now);
      const found: Fault[] = [];
      if (now - seen >= 7 * DAY) found.push({ kind: "gone", looks: 1, text: "Nobody heard from it for seven days." });
      // Its question to the crib is open for 25 seconds at most, so it is awake and near.
      if (now - this.talked(who) < 60_000) found.push({ kind: "login", looks: 3, text: "It speaks with the crib, and the login of the server does not work." });
      return this.note(who, now, found, ["gone", "login"]);
    }
    let reading: Reading;
    try { reading = readProbe(answer.text); } catch (error) {
      console.error(error);
      return this.note(who, now, [{ kind: "reading", looks: 3, text: "It answers, and its answer cannot be read." }], ["reading"]);
    }
    if (reading.game !== undefined) reading.version = this.version(who, reading.game);
    this.data.query("INSERT OR REPLACE INTO reading VALUES (?, ?, ?, ?)").run(who, now, answer.place, JSON.stringify(reading));
    this.note(who, now, faultsOf(reading, this.store.version(who)?.hash));
  }

  /** What is not in `found` is over. With `only`, this look says nothing about the other kinds. */
  private note(who: Handheld, now: number, found: Fault[], only?: string[]): void {
    const open = z.array(z.object({ id: z.number(), kind: z.string() })).parse(this.data.query("SELECT id, kind FROM trouble WHERE who = ? AND until IS NULL").all(who));
    for (const { kind, text, looks } of found) {
      const old = open.find((one) => one.kind === kind);
      if (old === undefined) this.data.query("INSERT INTO trouble (who, kind, text, looks, needs, since) VALUES (?, ?, ?, 1, ?, ?)").run(who, kind, text, looks, now);
      else this.data.query("UPDATE trouble SET looks = looks + 1, text = ? WHERE id = ?").run(text, old.id);
    }
    for (const { id, kind } of open) if (!found.some((one) => one.kind === kind) && (only === undefined || only.includes(kind))) this.data.query("UPDATE trouble SET until = ? WHERE id = ?").run(now, id);
  }

  /** For the service, and for ever. */
  async watch(every = EVERY): Promise<never> {
    while (true) {
      await this.look().catch(console.error);
      await Bun.sleep(every);
    }
  }
}

/** Over SSH, with the key that only the server has. Undefined for `Health` when the crib has no such key, as in a test. */
export function overLogin(folder: string): Ask | undefined {
  const key = join(folder, "ssh/k");
  if (!existsSync(key)) return undefined;
  const probe = Bun.file(join(import.meta.dir, "probe.sh"));
  return async (who) => {
    const script = await probe.text();
    for (const [number, address] of PLAYERS[who].addresses.entries()) {
      const child = Bun.spawn(["ssh", "-i", key, "-o", `UserKnownHostsFile=${join(folder, "ssh/known")}`, "-o", "BatchMode=yes", "-o", "ConnectTimeout=6", "-o", "ServerAliveInterval=5", "-o", "ServerAliveCountMax=2", `root@${address}`, "nice -n 19 sh -s"],
        { env: process.env, stdin: new Blob([script]), stdout: "pipe", stderr: "ignore", timeout: 40_000 });
      const text = await new Response(child.stdout).text();
      const code = await child.exited;
      // 255 is from ssh itself. A handheld that goes to sleep in the middle gives half an answer, and that is no answer.
      if (code === 0) return { text, place: number === 0 ? "home" : "away" };
    }
    return undefined;
  };
}
