/** Words of a player that get no answer: docs/game-threads.md, "When nobody answers". The crib does all of it alone, because Homeboy and the builders can be away for the same reason, as at the limit of the plan. */
import { readdirSync } from "node:fs";
import { z } from "zod";
import type { Agent, Builders } from "./builders";
import { Files } from "./files";
import { PLAYERS } from "./home";
import { Handheld, type Store } from "./store";
import type { Line, Place, Talk } from "./talk";

/** The slowest of the first 46 answers took 105 seconds. */
export const PATIENCE = 180_000;
const EVERY = 5000;
/** An agent that ended its turn with no answer is asked one time more after this. */
const REST = 30_000;
/** The next try to start an agent again comes after this time, then after two times as long, and so on to the longest. */
const [AGAIN, LONGEST] = [120_000, 30 * 60_000];
/** After a day the words are for a person to see in `bin/crib state`. */
const DAY = 24 * 3600_000;
/** No promise of a time, because nobody knows it. */
export const BUSY = "Homeboy is busy right now. Your words are kept, and the answer comes here.";

const Word = z.object({ who: Handheld, text: z.string(), at: z.string() });
type Word = z.infer<typeof Word>;
/** `wait-<place>.json`: there while words wait or an agent cannot work. `said`, `told` and `asked` have the number of the first line of the wait for which it was done, so each comes one time for each wait. */
const Wait = z.object({
  said: z.number().optional(), told: z.number().optional(), asked: z.number().optional(),
  /** Since when the agent of this talk cannot work, and why. */
  failed: z.object({ at: z.number(), why: z.string() }).optional(),
  /** Somebody else answered in that time. */
  answered: z.boolean().default(false),
  tries: z.number().default(0), next: z.number().default(0),
  /** Words that did not get to the agent at all. The others are in its conversation. */
  missed: z.array(Word).default([]),
});
type Wait = z.infer<typeof Wait>;
const NONE: Wait = Wait.parse({});

type Words = (Line & { from: Handheld })[];
/** What the players said since the last answer. A note is no answer. */
function open(lines: Line[]): Words {
  return lines.slice(lines.findLastIndex(({ from }) => from === "homeboy") + 1).filter((line): line is Line & { from: Handheld } => line.from === "1" || line.from === "2");
}
const clean = (text: string): string => text.replaceAll("[", "(").replaceAll("]", ")");
const time = (at: string | number): string => new Date(at).toLocaleString("sv").slice(5, 16);
const quote = (words: Word[]): string => words.map(({ who, text, at }) => `${time(at)} ${PLAYERS[who].who}: ${clean(text)}`).join("\n");

/** For `bin/crib state`: one line for each talk in which words wait. */
export function waiting(store: Store, talk: Talk, now = Date.now()): string[] {
  const files = new Files(store.folder);
  return talk.places().flatMap((place) => {
    const words = open(talk.lines(place));
    const first = words[0];
    const { failed } = files.read(`wait-${place}.json`, Wait) ?? NONE;
    if (first === undefined && failed === undefined) return [];
    const name = Handheld.safeParse(place).success ? `HOMEBOY of handheld ${place}` : place;
    const who = [...new Set(words.map(({ from }) => from))].sort().join(" and ");
    const why = failed === undefined ? "" : `${first === undefined ? "its agent does not work" : ". Its agent does not work"} since ${time(failed.at)}: ${failed.why}`;
    return [`${name}: ${first === undefined ? "" : `words of handheld ${who} wait since ${time(first.at)}${now - Date.parse(first.at) < PATIENCE && failed === undefined ? " (that is not long)" : ""}`}${why}`];
  });
}

export class Waits {
  private readonly files: Files;
  constructor(private readonly store: Store, private readonly talk: Talk, private readonly builders: Builders, private readonly clock = Date.now) { this.files = new Files(store.folder); }

  private homeboyRests = 0;

  private read(place: Place): Wait { return this.files.read(`wait-${place}.json`, Wait) ?? NONE; }
  /** Always on what is in the file now, because words can come while an agent gets others. */
  private change(place: Place, what: Partial<Wait>): Wait {
    const wait = { ...this.read(place), ...what };
    this.files.write(`wait-${place}.json`, JSON.stringify(wait, null, 2));
    return wait;
  }

  /** Brings the words of a player to the agent of that talk. When it cannot have them they wait here, in their order. */
  async fromPlayer(who: Handheld, place: Place, text: string): Promise<void> {
    const word: Word = { who, text, at: new Date(this.clock()).toISOString() };
    let why = "";
    // What came before goes first.
    if (this.read(place).missed.length === 0) {
      try { return await this.builders.fromPlayer(who, place, text); } catch (error) { console.error(error); why = said(error); }
    }
    const { missed, failed, next } = this.read(place);
    // New words are a reason to try at once, and the first failure is not.
    this.change(place, { missed: [...missed, word], failed: failed ?? { at: this.clock(), why }, next: failed === undefined ? this.clock() + AGAIN : Math.min(next, this.clock()) });
  }

  async look(): Promise<void> {
    for (const place of this.talk.places()) await this.one(place).catch(console.error);
  }

  private async one(place: Place): Promise<void> {
    const words = (): Words => open(this.talk.lines(place));
    const first = words()[0];
    if (!this.files.has(`wait-${place}.json`) && (first === undefined || this.clock() - Date.parse(first.at) > DAY)) return;
    // Somebody is telling it at this moment, so what bb says of it is old.
    const agent: Agent = this.builders.busy(place) ? { is: "works" } : await this.builders.how(place);
    const now = this.clock();
    let wait = this.read(place);
    const cannot = agent.is === "failed" || wait.missed.length > 0;
    if (cannot && wait.failed === undefined) wait = this.change(place, { failed: { at: now, why: agent.why ?? "nobody knows why" }, next: now + AGAIN });
    const { failed } = wait;
    if (cannot && !wait.answered && this.talk.lines(place).some((line) => line.from === "homeboy" && Date.parse(line.at) > (failed?.at ?? now))) wait = this.change(place, { answered: true });
    if (!cannot && failed !== undefined && agent.is !== "unknown") {
      if (wait.answered) await this.builders.tellAgent(place, `[from the crib. You could not work from ${time(failed.at)} on: ${clean(failed.why)}. In that time somebody else answered the players. Read what was said before you go on: bin/crib talk ${place}]`);
      wait = this.change(place, { failed: undefined, answered: false, tries: 0, next: 0 });
    }
    if (first !== undefined) await this.late(place, words(), agent, cannot);
    // bb begins a turn again by itself when it knows when the limit ends.
    if (cannot && now >= wait.next && agent.again === undefined && now - (failed?.at ?? now) < DAY) await this.again(place, agent);
    if (words().length === 0 && !cannot && this.read(place).failed === undefined) this.files.drop(`wait-${place}.json`);
  }

  /** The player reads that his words are kept, and Homeboy gets them. */
  private async late(place: Place, words: Words, agent: Agent, cannot: boolean): Promise<void> {
    const first = words[0];
    if (first === undefined) return;
    const since = this.clock() - Date.parse(first.at);
    const all = quote(words.map(({ from, text, at }) => ({ who: from, text, at })));
    if (!cannot && agent.is === "rests" && since >= REST && this.read(place).asked !== first.id) {
      await this.builders.tellAgent(place, `[from the crib. These words have no answer in the talk, and he does not see what you write in your thread. Answer him now with bin/crib say ${place} '...', also when there is nothing to do.]\n${all}`);
      this.change(place, { asked: first.id });
    }
    if (!cannot && since < PATIENCE) return;
    const { said: told, failed } = this.read(place);
    if (told !== first.id) { this.talk.add(place, "note", BUSY); this.change(place, { said: first.id }); }
    if (this.read(place).told === first.id || this.builders.isHomeboy(place) || this.clock() < this.homeboyRests) return;
    const why = failed?.why ?? { works: "it works, and it said nothing in three minutes", rests: "it is at rest, and it said nothing when the crib asked it again", failed: "it failed", unknown: "bb does not say how it is" }[agent.is];
    const next = failed === undefined ? "" : agent.again !== undefined ? ` bb starts it again at ${time(agent.again)}.` : " The crib tries to start it again, and goes on with that.";
    const name = Handheld.safeParse(place).success ? `The agent of the talk of handheld ${place}` : `The builder of ${place}`;
    try {
      await this.builders.toHomeboy(`[from the crib. ${name} did not answer since ${time(first.at)}, because: ${clean(why)}. Nobody wrote this.]\n${all}\n[He reads on his screen that Homeboy is busy and that his words are kept. Answer him: cd ~/dev/homeboy-pro && bin/crib say ${place} '...'.${next} It gets all words one time, so do not send them. When you do the work yourself, say so in the talk: it reads the talk first.]`);
      this.change(place, { told: first.id });
    } catch (error) {
      // Homeboy can be away for the same reason, and that must not stop what the crib does for the builder.
      console.error(error);
      this.homeboyRests = this.clock() + 60_000;
    }
  }

  /** One try to bring the agent back: with the words that it did not get, or else with the turn that failed. */
  private async again(place: Place, agent: Agent): Promise<void> {
    const { tries, missed, failed } = this.read(place);
    this.change(place, { tries: tries + 1, next: this.clock() + Math.min(AGAIN * 2 ** (tries + 1), LONGEST) });
    if (missed.length === 0) return this.builders.retry(agent);
    try {
      await this.builders.tellAgent(place, `[from the crib. These words waited for you, because: ${clean(failed?.why ?? "")}. They are all here in their order, one time. Somebody else can have answered: read bin/crib talk ${place} first, and then answer there with bin/crib say ${place} '...'.]\n${quote(missed)}`);
      this.change(place, { missed: this.read(place).missed.slice(missed.length), answered: false });
    } catch (error) { this.change(place, { failed: { at: failed?.at ?? this.clock(), why: said(error) } }); }
  }

  /** For the service, and for ever. */
  async watch(every = EVERY): Promise<never> {
    while (true) {
      await Bun.sleep(every);
      await this.look().catch(console.error);
    }
  }
}
const said = (error: unknown): string => (error instanceof Error ? error.message : String(error)).replace(/\s+/g, " ").slice(0, 200);
