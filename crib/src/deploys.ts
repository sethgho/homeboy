/** Tells the builder of a game one time what became of a version that it deployed: it is there, it cannot get there, or it is slow there. So no builder waits for a handheld. */
import { z } from "zod";
import { Files } from "./files";
import { GIVES_UP, type State, states } from "./state";
import { Handheld, NAME, type Store } from "./store";

const Told = z.record(z.object({ deployed: z.string(), said: z.array(z.string()) }));
/** A minute of a game says enough. Then a picture may take 12 ms, and one of a hundred may be late. */
const [ENOUGH, MOST_MS, MOST_LATE] = [3600, 12, 0.01];
const EVERY = 30_000;
/** After words that did not get through. */
const AGAIN = 10 * 60_000;

export class Deploys {
  private readonly files: Files;
  private readonly rests = new Map<string, number>();

  /** `tell` throws when the builder does not have the words. */
  constructor(private readonly store: Store, private readonly hasBuilder: (title: string) => boolean, private readonly tell: (title: string, text: string) => Promise<void>, private readonly clock = Date.now) { this.files = new Files(store.folder); }

  async look(): Promise<void> {
    const all = Handheld.options.flatMap((who) => states(this.store, who).filter((state) => state.wanted.deployed !== undefined).map((state) => ({ who, state })));
    for (const title of new Set(all.map(({ state }) => state.title))) {
      const of = all.filter(({ state }) => state.title === title);
      const newest = of.reduce((a, b) => (a.state.wanted.deployed ?? "") >= (b.state.wanted.deployed ?? "") ? a : b).state.wanted;
      const news = this.news(title, newest.version ?? 1, of.filter(({ state }) => state.wanted.version === newest.version));
      const told = this.files.read("told.json", Told) ?? {};
      const last = told[title];
      const said = last !== undefined && last.deployed === newest.deployed ? last.said : [];
      const fresh = news.filter(({ key }) => !said.includes(key));
      if (fresh.length === 0 || !this.hasBuilder(title) || this.clock() < (this.rests.get(title) ?? 0)) continue;
      try { await this.tell(title, fresh.map(({ text }) => text).join("\n")); } catch (error) {
        console.error(error);
        this.rests.set(title, this.clock() + AGAIN);
        continue;
      }
      this.files.write("told.json", JSON.stringify({ ...told, [title]: { deployed: newest.deployed ?? "", said: [...said, ...fresh.map(({ key }) => key)] } }, null, 2));
    }
  }

  private news(title: string, version: number, of: { who: Handheld; state: State }[]): { key: string; text: string }[] {
    const slow = of.flatMap(({ who, state }) => {
      const cost = this.store.costs(who)[title];
      if (state.is !== "has" || cost?.version !== version || cost.pictures < ENOUGH || (cost.mean <= MOST_MS * 1000 && cost.late <= cost.pictures * MOST_LATE)) return [];
      return [{ key: `slow ${who}`, text: `Version ${version} is slow on the handheld of ${NAME[who]}: ${(cost.mean / 1000).toFixed(1)} ms a picture, at most ${(cost.most / 1000).toFixed(1)}, and ${cost.late} late of ${cost.pictures}. A picture may take ${MOST_MS} ms.` }];
    });
    const failed = of.filter(({ state }) => state.is === "failed" && (state.times ?? 0) >= GIVES_UP)
      .map(({ who, state }) => ({ key: `failed ${who}`, text: `Version ${version} did not get to the handheld of ${NAME[who]} at ${state.times} visits: ${state.why}. The crib goes on with it.` }));
    const there = of.every(({ state }) => state.is === "has" || state.is === "newer")
      ? [{ key: "there", text: `Version ${version} is on the handheld${of.length === 1 ? "" : "s"} of ${of.map(({ who }) => NAME[who]).join(" and ")}. There is nothing to do.` }] : [];
    return [...failed, ...there, ...slow];
  }

  /** For the service, and for ever. */
  async watch(every = EVERY): Promise<never> {
    while (true) {
      await this.look().catch(console.error);
      await Bun.sleep(every);
    }
  }
}
