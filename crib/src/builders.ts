/** The way from the crib to the agents, each in a thread of bb where the operator can read along: the builder of each game, and Homeboy for the rest. */
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { Files, flock } from "./files";
import { names } from "./games";
import { PLAYERS } from "./home";
import { Handheld, type Store, Title } from "./store";
import type { Place, Talk } from "./talk";

/** A builder at rest with more than this gets a shorter memory: a long one is slow. The work of five builders was counted again with other lines: from 150,000 to 300,000 the cost is the same within 2 %, and a higher line shortens more often in the middle of work. */
const FULL = 150_000;
/** No program of bb holds a talk for longer. */
const LONGEST = 180_000;

const Thread = z.string().regex(/^thr_[a-z0-9]+$/);
const Threads = z.array(z.object({ id: Thread, title: z.string().nullable(), createdAt: z.number() }));
const Shown = z.object({ thread: z.object({ status: z.string(), archivedAt: z.number().nullish(), activeBackgroundAgentCount: z.number().default(0) }) });
const Context = z.object({ usage: z.object({ usedTokens: z.number().optional(), snapshot: z.object({ usedTokens: z.number() }).nullish() }).nullish() });
/** `builder-<TALK>`: the thread, and the sum of each file that it was told to read. */
const Builder = z.object({ thread: Thread.optional(), read: z.record(z.string()) });
/** `works-<place>`: there from the time when somebody gets words until its thread rests. With no thread yet, somebody is just telling it. */
const Works = z.object({ at: z.number(), thread: Thread.optional() });

/** A retry that bb has in its queue, because it knows when the limit ends. */
const Retries = z.object({ retries: z.array(z.object({ sendAt: z.number().nullable() })) });
const Events = z.array(z.object({ type: z.string(), data: z.object({ detail: z.string().optional(), message: z.string().optional() }) }));

/** How the agent of a talk is. `again` is when bb starts it again by itself. */
export type Agent = { is: "works" | "rests" | "failed" | "unknown"; thread?: string; why?: string; again?: number };

const NOW_OR_NOT = 2 | 4;

/** Throws with what the program said when it does not end well. */
async function run(words: string[], input = ""): Promise<string> {
  const child = Bun.spawn(words, { env: process.env, stdin: new Blob([input]), stdout: "pipe", stderr: "pipe", timeout: LONGEST });
  const [out, said] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  if (await child.exited !== 0) throw new Error(`${words.slice(0, 3).join(" ")}: ${(said.trim() || out.trim()).slice(0, 300)}`);
  return out;
}

export type Places = { root: string; homeboy: string };
const HERE: Places = { root: join(import.meta.dir, "../.."), homeboy: join(homedir(), ".config/homies/homies/homeboy") };

export class Builders {
  private readonly files: Files;
  private readonly turns = new Map<Place, Promise<unknown>>();

  constructor(private readonly store: Store, private readonly at = HERE) { this.files = new Files(store.folder); }

  /** While the thread of a talk works. */
  busy(place: Place): boolean { return this.files.has(`works-${place}`); }

  /** Throws when the agent of that talk cannot be reached. Then the words wait: waits.ts. */
  async fromPlayer(who: Handheld, place: Place, text: string): Promise<void> {
    // Only the crib writes a line in square brackets.
    const words = text.replaceAll("[", "(").replaceAll("]", ")");
    if (place === who) {
      const message = `[from the handheld of ${PLAYERS[who].who}]\n${words}\n[Answer him with: cd ~/dev/homeboy-pro && bin/crib say ${who} '...'. What you may do for him is in docs/homeboy.md, under "The talk".]`;
      return this.turn(place, () => this.toPlayers(who, message));
    }
    const holders = Handheld.options.filter((one) => one === who || this.store.holders(place).includes(one));
    if (this.store.isOld(place)) {
      const message = `[from the handheld of ${PLAYERS[who].who}, in the talk of ${place}. That is a game of an old machine: it has no builder, and nobody can change it.]\n${words}\n[Answer him in that talk with: cd ~/dev/homeboy-pro && bin/crib say ${place} '...']`;
      return this.turn(place, () => this.tell("homeboy", message));
    }
    const message = `[from the handheld of ${PLAYERS[who].who}. Game: ${place}. Its holders: ${names(holders)}.]\n${words}`;
    return this.turn(place, () => this.toBuilder(place, message));
  }

  private toPlayers(who: Handheld, message: string): Promise<string | undefined> {
    return this.tell(`homeboy-${who}`, message).catch((error: unknown) => { console.error(error); return this.tell("homeboy", message); });
  }

  /** What the crib has to say to the agent of a talk. Throws when it cannot be reached. */
  async tellAgent(place: Place, message: string): Promise<void> {
    const player = Handheld.safeParse(place);
    return this.turn(place, () => player.success ? this.toPlayers(player.data, message) : this.store.isOld(place) ? this.tell("homeboy", message) : this.toBuilder(place, message));
  }

  /** True when Homeboy itself has this talk, because the game has no builder. */
  isHomeboy(place: Place): boolean { return !Handheld.safeParse(place).success && this.store.isOld(place); }

  /** Asks bb how the agent of a talk is. */
  async how(place: Place): Promise<Agent> {
    const player = Handheld.safeParse(place);
    const thread = !player.success && !this.store.isOld(place) ? this.files.read(`builder-${place}`, Builder)?.thread
      : (player.success ? await this.thread(`homeboy-${place}`) : undefined) ?? await this.thread("homeboy");
    if (thread === undefined) return { is: "unknown" };
    try {
      const { thread: now } = Shown.parse(JSON.parse(await run(["bb", "thread", "show", thread, "--json"])));
      if (now.status !== "error") return { is: now.status === "idle" ? "rests" : "works", thread };
      const { retries } = Retries.parse(JSON.parse(await run(["bb", "provider-retry", "status", thread, "--json"])));
      return { is: "failed", thread, why: await this.why(thread), again: retries[0]?.sendAt ?? undefined };
    } catch (error) { console.error(error); return { is: "unknown", thread }; }
  }

  /** The last error of a thread, in its own words. */
  private async why(thread: string): Promise<string> {
    const known = this.reasons.get(thread);
    if (known !== undefined && Date.now() - known.at < 60_000) return known.why;
    const all = Events.parse(JSON.parse(await run(["bb", "thread", "log", thread, "--format", "json", "--all"])).filter((event: unknown) => z.object({ type: z.literal("provider/error") }).safeParse(event).success));
    const last = all.at(-1)?.data;
    const why = (last?.detail ?? last?.message ?? "its turn failed").replace(/\s+/g, " ").slice(0, 200);
    this.reasons.set(thread, { at: Date.now(), why });
    return why;
  }
  private readonly reasons = new Map<string, { at: number; why: string }>();

  /** The turn that failed one time more. The words are in the conversation already, so nothing comes two times. */
  async retry({ thread }: Agent): Promise<void> { if (thread !== undefined) await run(["bb", "thread", "retry", thread, "--reason", "the words of a player wait"]); }

  /** For the start of the service: words of a player that were on their way to an agent when the service ended go again. An agent can get them two times, and that is better than never. */
  async again(talk: Talk, fromPlayer: (who: Handheld, place: Place, text: string) => Promise<void> = (...words) => this.fromPlayer(...words)): Promise<void> {
    const cut = readdirSync(this.store.folder).filter((name) => name.startsWith("works-") && !name.endsWith(".part")).map((name) => name.slice("works-".length));
    await Promise.all(cut.filter((place) => this.files.read(`works-${place}`, Works)?.thread === undefined).map(async (place) => {
      const lines = talk.lines(place);
      for (const { from, text } of lines.slice(lines.findLastIndex((line) => line.from === "homeboy") + 1)) {
        if (from === "1" || from === "2") await fromPlayer(from, place, text).catch(console.error);
      }
    }));
  }

  /** What the crib itself has to say, as about a fault of a handheld. Throws when Homeboy does not have it. */
  async toHomeboy(message: string): Promise<void> { await this.tell("homeboy", message); }

  /** What the crib has to say to the builder of a game about its version. Throws when the builder does not have it. A game with no builder gets none for this. */
  async fromCrib(title: string, text: string): Promise<void> {
    return this.turn(title, () => this.tell(`homeboy-game-${title.toLowerCase()}`, `[from the crib about ${title}. Nobody wrote this, and it needs no answer.]\n${text}`));
  }
  hasBuilder(title: string): boolean { return this.files.has(`builder-${title}`); }

  /** Throws when the builder does not have the words. */
  async fromHomeboy(title: string, text: string): Promise<void> {
    const holders = names(this.store.holders(Title.parse(title))) || "nobody yet";
    return this.turn(title, () => this.toBuilder(title, `[from Homeboy or a helper of Homeboy. Game: ${title}. Its holders: ${holders}.]\n${text}`));
  }

  /** Each talk gets one message after the other, also from two programs, so that two players do not start two builders. */
  private turn(place: Place, tell: () => Promise<string | undefined>): Promise<void> {
    const works = (thread?: string): void => this.files.write(`works-${place}`, JSON.stringify({ at: Date.now(), thread }));
    works();
    return this.alone(place, async () => {
      works();
      let thread: string | undefined;
      try { thread = await tell(); } finally {
        if (thread === undefined) this.files.drop(`works-${place}`); else works(thread);
      }
    });
  }

  private alone<T>(place: Place, work: () => Promise<T>): Promise<T> {
    const mine = (this.turns.get(place) ?? Promise.resolve()).then(async () => {
      const lock = openSync(join(this.store.folder, `lock-${place}`), "a", 0o600);
      try {
        while (flock(lock, NOW_OR_NOT) !== 0) await Bun.sleep(100);
        return await work();
      } finally { closeSync(lock); }
    });
    this.turns.set(place, mine.catch(() => undefined));
    return mine;
  }

  /** `homie tell` brings back an agent that rests, with its whole conversation. Gives its thread. */
  private async tell(session: string, message: string): Promise<string | undefined> {
    await run(["homie", "tell", session, "-"], message);
    return this.thread(session);
  }

  private async thread(session: string): Promise<string | undefined> {
    try {
      const all = Threads.parse(JSON.parse(await run(["bb", "thread", "list", "--json"])));
      return all.filter((one) => one.title === session).sort((a, b) => b.createdAt - a.createdAt)[0]?.id;
    } catch (error) { console.error(error); return undefined; }
  }

  private async toBuilder(title: string, message: string): Promise<string | undefined> {
    const name = `game-${title.toLowerCase()}`;
    const known = this.files.read(`builder-${title}`, Builder);
    const read = this.prompt();
    const changed = known === undefined ? [] : Object.keys(read).filter((file) => known.read[file] !== read[file]);
    const all = [message,
      `[Answer in the talk of the game with: cd ~/dev/homeboy-pro && bin/crib say ${title} '...'. All its holders read it. Your rules are in ${join(this.at.homeboy, "lilhomies/game.md")}. They hold always: read them again when you do not have them in front of you, as after a compaction.]`,
      ...(changed.length === 0 ? [] : [`[Changed since the last message, so read it again before you work: ${changed.join(", ")}.]`]),
    ].join("\n");
    let thread: string | undefined;
    try { thread = await this.tell(`homeboy-${name}`, all) ?? known?.thread; } catch (error) {
      if (known !== undefined) throw error;
      await run(["homie", "spawn", "homeboy", "game", name, "--cwd", this.at.root, "-"], all);
      thread = await this.thread(`homeboy-${name}`);
      // Else it wakes Homeboy at the end of each turn.
      if (thread !== undefined) await run(["bb", "thread", "update", thread, "--parent-notifications", "stuck"]).catch(console.error);
    }
    this.files.write(`builder-${title}`, JSON.stringify({ thread, read }, null, 2));
    return thread;
  }

  /** What a builder must have read, each with its sum: its prompt, our two guides, that of the home, and the skills that Homeboy gives it. */
  private prompt(): Record<string, string> {
    const skills = join(this.at.homeboy, ".claude/skills");
    const files = [
      [join(this.at.homeboy, "lilhomies/game.md"), join(this.at.homeboy, "lilhomies/game.md")],
      ...["docs/games.md", "docs/engine.md", "carts/HOME.md"].map((name) => [name, join(this.at.root, name)]),
      ...(existsSync(skills) ? readdirSync(skills).sort() : []).map((name) => [`the skill ${name}`, join(skills, name, "SKILL.md")]),
    ] as [string, string][];
    return Object.fromEntries(files.filter(([, path]) => existsSync(path)).map(([name, path]) => [name, createHash("sha256").update(readFileSync(path)).digest("hex")]));
  }

  /** Asks bb about the threads that got words, until each of them rests. For the service, and for ever. */
  async watch(every = 3000): Promise<never> {
    while (true) {
      await Bun.sleep(every);
      for (const file of readdirSync(this.store.folder).filter((name) => name.startsWith("works-") && !name.endsWith(".part"))) {
        await this.look(file.slice("works-".length), every).catch(console.error);
      }
    }
  }

  private async look(place: Place, young: number): Promise<void> {
    const works = this.files.read(`works-${place}`, Works);
    if (works === undefined) return;
    const { thread } = works;
    // Somebody is telling it, or was when its program ended.
    if (thread === undefined) { if (Date.now() - works.at > 4 * LONGEST) this.files.drop(`works-${place}`); return; }
    // A thread needs a moment to begin.
    if (Date.now() - works.at < young || await this.runs(thread)) return;
    // New words can have come while bb answered.
    const now = this.files.read(`works-${place}`, Works);
    if (now?.at !== works.at || now.thread !== thread) return;
    this.files.drop(`works-${place}`);
    if (!Handheld.safeParse(place).success && this.files.read(`builder-${place}`, Builder)?.thread === thread) await this.alone(place, () => this.compact(thread));
  }

  /** False also when bb does not know, so that no handheld shows it for ever. */
  private async runs(id: string): Promise<boolean> {
    try {
      const { thread } = Shown.parse(JSON.parse(await run(["bb", "thread", "show", id, "--json"])));
      return (thread.archivedAt ?? null) === null && (!["idle", "error"].includes(thread.status) || thread.activeBackgroundAgentCount > 0);
    } catch (error) { console.error(error); return false; }
  }

  private async compact(thread: string): Promise<void> {
    const { usage } = Context.parse(JSON.parse(await run(["bb", "thread", "context", thread, "--json"])));
    if ((usage?.snapshot?.usedTokens ?? usage?.usedTokens ?? 0) > FULL) await run(["bb", "thread", "compact", thread]);
  }
}
