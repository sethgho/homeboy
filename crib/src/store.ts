/** What the crib keeps, in one folder outside the repository: the key, the carts, our programs, the list of each handheld and its last news. */
import { createHash, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { Files } from "./files";
import { PLAYERS } from "./home";

export const TalkName = z.string().regex(/^[A-Z0-9-]{1,16}$/);
/** The name of a game's file on the shelf, and of its talk. HOMEBOY is the talk about the handheld, and 1 and 2 are the handhelds in `bin/crib`. */
export const Title = TalkName.refine((title) => !["HOMEBOY", "1", "2"].includes(title), "no game may have this name");
export const Hash = z.string().regex(/^[0-9a-f]{64}$/);
export const Handheld = z.enum(["1", "2"]);
export type Handheld = z.infer<typeof Handheld>;
/** What a handheld calls the friend, and what the notes call both. */
export const NAME: Record<Handheld, string> = { 1: PLAYERS[1].name, 2: PLAYERS[2].name };

/** A handheld takes no bigger cart: INBOX in host/menu. */
export const MOST = 0x3100000;
const Cart = z.object({ title: Title, hash: Hash, size: z.number().int().positive().max(MOST), version: z.number().int().positive().default(1),
  /** On a list: since when, and when somebody deployed this version. A build that we made again for a new engine keeps that time, so its builder hears nothing new. */
  since: z.string().optional(), deployed: z.string().optional() });

/** The version is in the label at the end of the file: bin/label. */
export function versionOf(bytes: Uint8Array): number {
  const end = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).subarray(-72);
  return end.length === 72 && end.toString("latin1", 64) === "HBCART03" ? end.readUInt16LE(0) : 1;
}
/** A game of an old machine from bin/retro: a mark stands before its label. Nobody can change such a game. */
export function isOldGame(bytes: Uint8Array): boolean { return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1", bytes.length - 672, bytes.length - 664) === "HBRETRO1"; }
/** What is new in this version: the last line of versions.txt when it was built. */
export function newsOf(bytes: Uint8Array): string {
  const end = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).subarray(-72);
  return end.length === 72 && end.toString("latin1", 64) === "HBCART03" ? (end.toString("latin1", 4, 64).split("\0")[0] ?? "") : "";
}
export type Cart = z.infer<typeof Cart>;
const Shelf = z.array(Cart);
/** The drawn label of each cartridge in the menu: docs/menu.md. The two players have one too. */
const Label = z.object({ hash: Hash, size: z.number().int().positive().max(1 << 20) });
const Labels = z.record(Label);
const PORTRAITS = ["PLAYER-2", "PLAYER-1"];
export const News = z.object({
  at: z.string(),
  battery: z.number().int(),
  free: z.number().int(),
  /** `since` is when the crib heard of this file for the first time. */
  has: z.array(z.object({ title: z.string(), hash: Hash, version: z.number().int().optional(), since: z.string().optional() })),
  /** The version of our programs, the last one that did not work there, and the one that waits on the card until nobody plays. */
  programs: Hash.optional(),
  programsSince: z.string().optional(),
  bad: Hash.optional(),
  ready: Hash.optional(),
  /** The sum of the lines of the labels that are there, or `none`. Older programs of a handheld have no labels and do not say it. */
  labels: z.string().optional(),
  /** What it could not take, why, and at how many visits after each other. */
  failed: z.array(z.object({ hash: Hash, why: z.string(), times: z.number().int() })).default([]),
});
export type News = z.infer<typeof News>;
const Version = z.object({ hash: Hash, size: z.number().int().positive(), since: z.string().optional() });
export type Version = z.infer<typeof Version>;
const Cost = z.object({ version: z.number().int(), pictures: z.number(), late: z.number(), mean: z.number(), most: z.number() });
/** What the pictures of one version of a game took on a handheld, in microseconds. The handheld counts them all. */
export type Cost = z.infer<typeof Cost>;
/** `batch` is the last one that counted, because a handheld sends one again when it heard no answer. */
const Costs = z.object({ batch: z.string().optional(), games: z.record(Cost) });
const Ticket = z.object({ word: z.string(), until: z.number() });

const DAY = 24 * 3600_000;

export class Store {
  constructor(readonly folder = process.env.CRIB_HOME ?? join(homedir(), ".local/state/homeboy-crib")) {
    this.files = new Files(folder);
    mkdirSync(join(folder, "carts"), { recursive: true, mode: 0o700 });
  }
  private readonly files: Files;

  /** Made one time. Nobody prints it: a handheld gets it with a ticket. */
  key(): string { return this.secret("key"); }

  /** The key that the two handhelds have for each other: for their network alone, and for the sign on what they send. */
  linkKey(): string { return this.secret("link-key"); }

  private secret(name: string): string {
    const path = join(this.folder, name);
    if (!existsSync(path)) this.files.write(name, randomBytes(16).toString("hex"));
    return readFileSync(path, "utf8").trim();
  }

  /** What a handheld needs to join the home Wi-Fi for a visit. It has the key that Wi-Fi makes of the name and the password, so the password itself is nowhere. */
  joinWifi(name: string, password: string): void {
    const ssid = Buffer.from(z.string().min(1).parse(name));
    if (ssid.length > 32) throw new Error("the name of a Wi-Fi has at most 32 bytes");
    const psk = pbkdf2Sync(z.string().min(8).max(63).parse(password), ssid, 4096, 32, "sha1").toString("hex");
    // A handheld gets the new one while it is still on the old one, so it knows both.
    const old = (this.wifi() ?? "").split(/(?<=^\}\n)/m).filter((one) => one !== "" && !one.includes(`ssid=${ssid.toString("hex")}\n`));
    this.files.write("wifi", [`network={\n  ssid=${ssid.toString("hex")}\n  scan_ssid=1\n  key_mgmt=WPA-PSK\n  psk=${psk}\n}\n`, ...old].slice(0, 3).join(""));
  }

  wifi(): string | undefined {
    const path = join(this.folder, "wifi");
    return existsSync(path) ? readFileSync(path, "utf8") : undefined;
  }

  /** A word that gets the key or the Wi-Fi one time, in the next two minutes. */
  ticket(): string {
    const word = randomBytes(16).toString("hex");
    this.files.write("ticket.json", JSON.stringify({ word, until: Date.now() + 120_000 }));
    return word;
  }

  /** True one time for each ticket. */
  redeem(word: string): boolean {
    const ticket = this.files.read("ticket.json", Ticket);
    if (ticket === undefined || ticket.word !== word || ticket.until < Date.now()) return false;
    this.files.drop("ticket.json");
    return true;
  }

  shelf(who: Handheld): Cart[] { return this.files.watch(`shelf-${who}.json`, Shelf) ?? []; }

  /** Puts a cart on the list of a handheld. A cart with the same title is replaced, also when it never arrived. */
  put(who: Handheld, title: string, bytes: Uint8Array, deployed?: string): Cart {
    const cart = Cart.parse({ title, hash: createHash("sha256").update(bytes).digest("hex"), size: bytes.length, version: versionOf(bytes) });
    this.files.write(join("carts", cart.hash), bytes);
    this.files.alone(() => this.files.write("versions.json", JSON.stringify([...this.versions().filter((one) => one.title !== cart.title || one.version !== cart.version), cart], null, 2)));
    this.list(who, { ...cart, deployed });
    return cart;
  }

  /** Puts a cart that the crib has on the list of a handheld. The same file two times changes nothing. */
  list(who: Handheld, cart: Cart): void {
    this.files.alone(() => {
      const old = this.shelf(who).find((one) => one.title === cart.title);
      if (old?.hash === cart.hash && (old.deployed !== undefined || cart.deployed === undefined)) return;
      const since = old?.hash === cart.hash ? old.since : new Date().toISOString();
      const deployed = cart.deployed ?? (old?.version === cart.version ? old.deployed : undefined);
      this.files.write(`shelf-${who}.json`, JSON.stringify([...this.shelf(who).filter((one) => one.title !== cart.title), { ...cart, since, deployed }], null, 2));
    });
  }

  /** A player deleted a game. It stays with his friend, and `put` brings it back. */
  drop(who: Handheld, title: string): void {
    this.files.alone(() => this.files.write(`shelf-${who}.json`, JSON.stringify(this.shelf(who).filter((one) => one.title !== title), null, 2)));
  }

  /** The newest version of a game that ever went on a list. */
  newest(title: string): Cart | undefined {
    return this.versions().filter((cart) => cart.title === title).sort((a, b) => b.version - a.version)[0];
  }

  /** The games of a handheld: on its list, or on its shelf at its last visit. */
  games(who: Handheld): string[] {
    const has = (this.news(who)?.has ?? []).map((cart) => cart.title).filter((title) => Title.safeParse(title).success);
    return [...new Set([...this.shelf(who).map((cart) => cart.title), ...has])];
  }

  /** The handhelds that share the talk of a game. */
  holders(title: string): Handheld[] { return Handheld.options.filter((who) => this.games(who).includes(title)); }

  /** The last build of each version of each game that ever went on a list. */
  versions(): Cart[] { return this.files.watch("versions.json", Shelf) ?? []; }

  /** The versions before the ones on the list of a handheld, so that a player can go back to each of them. */
  older(who: Handheld): Cart[] {
    const shelf = this.shelf(who);
    return this.versions().filter((one) => shelf.some((cart) => cart.title === one.title && cart.version > one.version));
  }

  /** The version of our programs that a handheld must have. */
  version(who: Handheld): Version | undefined { return this.files.watch(`version-${who}.json`, Version); }

  update(who: Handheld, bytes: Uint8Array): Version {
    const version: Version = { hash: createHash("sha256").update(bytes).digest("hex"), size: bytes.length, since: new Date().toISOString() };
    this.files.write(join("carts", version.hash), bytes);
    const old = this.version(who);
    if (old?.hash === version.hash) return old;
    this.files.write(`version-${who}.json`, JSON.stringify(version, null, 2));
    this.clear();
    return version;
  }

  /** Keeps the labels of a folder: `<TITLE>.label`. Says which ones are new. */
  keepLabels(labels: { title: string; bytes: Uint8Array }[]): string[] {
    return this.files.alone(() => {
      const old = this.files.read("labels.json", Labels) ?? {};
      const now = labels.map(({ title, bytes }) => [Title.parse(title), Label.parse({ hash: createHash("sha256").update(bytes).digest("hex"), size: bytes.length }), bytes] as const);
      const fresh = now.filter(([title, { hash }]) => old[title]?.hash !== hash);
      for (const [, { hash }, bytes] of fresh) this.files.write(join("carts", hash), bytes);
      if (fresh.length > 0) this.files.write("labels.json", JSON.stringify({ ...old, ...Object.fromEntries(fresh.map(([title, label]) => [title, label])) }, null, 2));
      return fresh.map(([title]) => title);
    });
  }
  /** The labels that a handheld must have, as the lines of an answer. */
  labels(who: Handheld): string {
    const all = this.files.watch("labels.json", Labels) ?? {};
    return [...PORTRAITS, ...this.games(who).sort()].flatMap((title) => { const one = all[title]; return one === undefined ? [] : [`label ${one.hash} ${one.size} ${title}\n`]; }).join("");
  }
  /** What the labels sum up to when a handheld must still get some. */
  misses(who: Handheld): string | undefined {
    const has = this.news(who)?.labels;
    const lines = this.labels(who);
    const sum = createHash("sha256").update(lines).digest("hex");
    return has === undefined || lines === "" || has === sum ? undefined : sum;
  }

  /** Throws away the builds that are in no list: a newer build of the same version took their place. A day is long enough for a handheld that still gets one. */
  private clear(): void {
    const used = new Set([...this.versions(), ...Object.values(this.files.watch("labels.json", Labels) ?? {}), ...Handheld.options.flatMap((who) => [...this.shelf(who), this.version(who) ?? []].flat())].map(({ hash }) => hash));
    for (const name of readdirSync(join(this.folder, "carts"))) {
      if (used.has(name)) continue;
      const file = statSync(join(this.folder, "carts", name), { throwIfNoEntry: false });
      if (file !== undefined && Date.now() - file.mtimeMs > DAY) this.files.drop(join("carts", name));
    }
  }

  /** True for a game of an old machine. */
  isOld(title: string): boolean {
    const path = this.cart(this.newest(title)?.hash ?? "0".repeat(64));
    return path !== undefined && isOldGame(readFileSync(path));
  }

  cart(hash: string): string | undefined {
    const path = join(this.folder, "carts", Hash.parse(hash));
    return existsSync(path) ? path : undefined;
  }

  news(who: Handheld): News | undefined { return this.files.watch(`news-${who}.json`, News); }
  /** What a handheld said at a visit. The crib adds since when it knows each file, and how often one did not come. A failure stays until the file is there or nobody wants it: the first question of a visit says nothing of the visit before it. */
  tell(who: Handheld, { failed, ...said }: Omit<News, "failed"> & { failed: { hash: string; why: string }[] }): void {
    const last = this.news(who);
    const there = [...said.has.map(({ hash }) => hash), said.programs, said.ready, ...failed.map(({ hash }) => hash)];
    const wanted = [...this.shelf(who).map(({ hash }) => hash), this.version(who)?.hash];
    const news: News = {
      ...said,
      has: said.has.map((one) => ({ ...one, since: last?.has.find((old) => old.title === one.title && old.hash === one.hash)?.since ?? said.at })),
      programsSince: last?.programs === said.programs ? last?.programsSince ?? said.at : said.at,
      failed: [
        ...failed.map((one) => ({ ...one, times: (last?.failed.find((old) => old.hash === one.hash)?.times ?? 0) + 1 })),
        ...(last?.failed ?? []).filter(({ hash }) => wanted.includes(hash) && !there.includes(hash)),
      ],
    };
    this.files.write(`news-${who}.json`, JSON.stringify(news, null, 2));
    // Another build is there now, also when it has the same version. What the one before it cost says nothing of it.
    const other = new Set(news.has.filter(({ title, hash }) => last?.has.some((old) => old.title === title && old.hash !== hash)).map(({ title }) => title));
    const costs = this.files.watch(`cost-${who}.json`, Costs);
    if (costs === undefined || !Object.keys(costs.games).some((title) => other.has(title))) return;
    this.files.write(`cost-${who}.json`, JSON.stringify({ ...costs, games: Object.fromEntries(Object.entries(costs.games).filter(([title]) => !other.has(title))) }, null, 2));
  }

  costs(who: Handheld): Record<string, Cost> { return this.files.watch(`cost-${who}.json`, Costs)?.games ?? {}; }
  /** Adds what the games of one batch cost, one time. Only the newest version that somebody played stays. */
  played(who: Handheld, batch: string, all: { title: string; cost: Cost }[]): void {
    if (this.files.watch(`cost-${who}.json`, Costs)?.batch === batch) return;
    const games = all.reduce<Record<string, Cost>>((sums, { title, cost }) => ({ ...sums, [title]: this.sum(sums[title], cost) }), this.costs(who));
    this.files.write(`cost-${who}.json`, JSON.stringify({ batch, games }, null, 2));
  }
  private sum(old: Cost | undefined, now: Cost): Cost {
    if (old !== undefined && (now.pictures <= 0 || old.version > now.version)) return old;
    return old?.version !== now.version ? now : {
      version: now.version, pictures: old.pictures + now.pictures, late: old.late + now.late, most: Math.max(old.most, now.most),
      mean: (old.mean * old.pictures + now.mean * now.pictures) / (old.pictures + now.pictures),
    };
  }
}
