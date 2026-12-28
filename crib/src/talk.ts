/** What is said about each game and with Homeboy, and the jobs that Homeboy gives a handheld. A folder of the crib has it, because the service and `bin/crib` are two programs. */
import { readdirSync } from "node:fs";
import { z } from "zod";
import { Files } from "./files";
import { Handheld } from "./store";

const Line = z.object({ id: z.number().int().positive(), from: z.enum(["1", "2", "homeboy", "note"]), text: z.string(), at: z.string(), said: z.string().optional() });
const Lines = z.array(Line);
type From = Handheld | "homeboy" | "note";
export type Line = z.infer<typeof Line> & { from: From };
/** Where something is said: the number of a handheld for its talk with Homeboy, or the title of a game. */
export type Place = string;
const Job = z.object({ id: z.number().int().positive(), script: z.string() });
export type Job = z.infer<typeof Job>;
const Done = z.object({ code: z.number().int(), out: z.string() });
export type Done = z.infer<typeof Done>;

/** So long somebody waits for the end of a job, and it is longer than the handheld lets a job run. */
export const JOB_LASTS = 90_000;
const KEEP = 200;
/** The screen of a handheld has only these letters. */
export const plain = (text: string): string => text.normalize("NFKD")
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, "\"").replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...")
  .replace(/\s+/g, " ").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 1200);

export class Talk {
  private readonly files: Files;
  constructor(folder: string) { this.files = new Files(folder); }

  lines(place: Place): Line[] {
    return this.files.watch(this.name(place), Lines) ?? [];
  }

  /** Every talk that has a file. */
  places(): Place[] { return readdirSync(this.files.folder).flatMap((name) => /^(?:talk|game)-([A-Z0-9-]+)\.json$/.exec(name)?.[1] ?? []); }

  private name(place: Place): string { return Handheld.safeParse(place).success ? `talk-${place}.json` : `game-${place}.json`; }

  /** `said` is the handheld's own name for what it says, because it says it again when no answer came. Undefined when it is here already or there is nothing in it. */
  add(place: Place, from: From, text: string, said?: string): Line | undefined {
    const lines = this.lines(place);
    const words = plain(text);
    if (words === "" || (said !== undefined && lines.some((line) => line.said === said))) return undefined;
    // From the clock, so that a talk that somebody took away does not begin again with numbers that the handheld heard before.
    const line: Line = { id: Math.max((lines.at(-1)?.id ?? 0) + 1, Math.floor(Date.now() / 1000)), from, text: words, at: new Date().toISOString(), said };
    this.files.write(this.name(place), JSON.stringify([...lines, line].slice(-KEEP), null, 2));
    return line;
  }

  /** The oldest job that has no end yet. One that is older than JOB_LASTS goes away: its asker was cut off (`timeout 10 bin/crib do`), and a handheld that woke up ran hundreds of them. */
  job(who: Handheld, now = Date.now()): Job | undefined {
    const names = readdirSync(this.files.folder).filter((name) => name.startsWith(`job-${who}-`) && name.endsWith(".json"));
    const ids = names.map((name) => Number(name.split("-")[2]?.split(".")[0])).sort((a, b) => a - b);
    for (const id of ids) if (now - id > JOB_LASTS) this.drop(who, id);
    const first = ids.find((id) => now - id <= JOB_LASTS);
    return first === undefined ? undefined : this.files.read(`job-${who}-${first}.json`, Job);
  }

  order(who: Handheld, script: string): Job {
    let id = Date.now();
    while (this.files.has(`job-${who}-${id}.json`)) id++;
    const job = { id, script };
    this.files.write(`job-${who}-${job.id}.json`, JSON.stringify(job));
    return job;
  }

  /** A job that nobody took goes away, so that it does not run hours later. */
  drop(who: Handheld, id: number): void { this.files.drop(`job-${who}-${id}.json`); }

  finish(who: Handheld, id: number, done: Done): void {
    if (!this.files.has(`job-${who}-${id}.json`)) return;
    this.files.write(`done-${who}-${id}.json`, JSON.stringify(done));
    this.drop(who, id);
  }

  /** The end of a job, one time. */
  done(who: Handheld, id: number): Done | undefined {
    const name = `done-${who}-${id}.json`;
    const done = this.files.read(name, Done);
    if (done !== undefined) this.files.drop(name);
    return done;
  }
}
