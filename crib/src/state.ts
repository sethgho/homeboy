/** What each handheld must have, and what it has. docs/deploy.md has the rules. All of it comes from what the crib keeps, so nobody asks a handheld for it. */
import { NAME, Handheld, type Store } from "./store";

/** The name of our programs among the games. No game has small letters. */
export const PROGRAMS = "programs";
/** After so many visits a file that does not come is a fault that somebody must hear of. */
export const GIVES_UP = 3;

export type State = {
  title: string;
  wanted: { hash: string; version?: number; since?: string; deployed?: string };
  has?: { hash: string; version?: number; since?: string };
  /** `ready`: our programs are on the card and wait until nobody plays. `newer`: his friend gave him a newer one. `refused`: our programs did not work there, and it does not take them again. */
  is: "has" | "newer" | "ready" | "waits" | "failed" | "refused";
  why?: string; times?: number;
};

export function states(store: Store, who: Handheld): State[] {
  const news = store.news(who);
  const failure = (hash: string): Pick<State, "is" | "why" | "times"> => {
    const one = news?.failed.find((failed) => failed.hash === hash);
    return one === undefined ? { is: "waits" } : { is: "failed", why: one.why, times: one.times };
  };
  const known = (hash: string): number | undefined => store.versions().find((cart) => cart.hash === hash)?.version;
  const games = store.shelf(who).map(({ title, hash, version, since, deployed }): State => {
    const there = news?.has.find((one) => one.title === title);
    const has = there === undefined ? undefined : { hash: there.hash, version: there.hash === hash ? version : there.version ?? known(there.hash), since: there.since };
    const is = has?.hash === hash ? { is: "has" as const } : (has?.version ?? 0) > version ? { is: "newer" as const } : failure(hash);
    return { title, wanted: { hash, version, since, deployed }, has, ...is };
  });
  const programs = store.version(who);
  if (programs === undefined) return games;
  const is = news?.programs === programs.hash ? { is: "has" as const } : news?.bad === programs.hash ? { is: "refused" as const } : news?.ready === programs.hash ? { is: "ready" as const } : failure(programs.hash);
  return [...games, { title: PROGRAMS, wanted: { hash: programs.hash, since: programs.since }, has: news?.programs === undefined ? undefined : { hash: news.programs, since: news.programsSince }, ...is }];
}

/** What another handheld was given after this one, when this one was left out. `bin/game deploy TITLE 1` is for a look at how fast it is, and the second step is easy to forget. */
export function leftOut(store: Store, who: Handheld, title: string): { who: Handheld; version?: number; hash: string } | undefined {
  const of = (one: Handheld): State | undefined => states(store, one).find((state) => state.title === title);
  const mine = of(who);
  if (mine === undefined) return undefined;
  for (const other of Handheld.options) {
    const its = of(other);
    if (its === undefined || its.wanted.hash === mine.wanted.hash || (its.wanted.since ?? "") <= (mine.wanted.since ?? "")) continue;
    // An old version that one handheld got back, one that did not work there, and one that his friend gave him already: nobody was left out.
    if ((its.wanted.version ?? 0) < (mine.wanted.version ?? 0) || its.is === "refused" || mine.has?.hash === its.wanted.hash) continue;
    return { who: other, version: its.wanted.version, hash: its.wanted.hash };
  }
  return undefined;
}

/** One line for each handheld that must have it. */
export function told(store: Store, title: string, time: (at: string) => string): string[] {
  return Handheld.options.flatMap((who) => {
    const state = states(store, who).find((one) => one.title === title);
    if (state === undefined) return [];
    const { wanted, has, is, why, times } = state;
    const name = ({ hash, version }: { hash: string; version?: number }): string => version === undefined ? hash.slice(0, 8) : `${version}`;
    const since = (at?: string): string => at === undefined ? "" : ` since ${time(at)}`;
    const old = has === undefined ? "does not have it yet" : has.version !== undefined && has.version === wanted.version ? `has an older build of ${name(has)}` : `has ${name(has)}`;
    const news = store.news(who);
    const what = {
      has: `has ${name(wanted)}${since(has?.since)}`,
      newer: `has ${name(has ?? wanted)} from his friend, and the crib knows ${name(wanted)}`,
      ready: `${old}. ${name(wanted)} is on the card and goes in when nobody plays`,
      waits: `${old}, and gets ${name(wanted)} when it is awake on a Wi-Fi`,
      failed: `${old}. ${name(wanted)} did not come at the last ${times === 1 ? "visit" : `${times} visits`}: ${why}. The crib goes on with it`,
      refused: `${old}. ${name(wanted)} did not work there, so it went back`,
    }[is];
    const cost = store.costs(who)[title];
    const played = cost === undefined ? "" : `. Version ${cost.version} there: ${(cost.mean / 1000).toFixed(1)} ms a picture, at most ${(cost.most / 1000).toFixed(1)}, ${cost.late} late of ${cost.pictures}`;
    const left = leftOut(store, who, title);
    const behind = left === undefined ? "" : `. Only handheld ${left.who} was given ${left.version !== undefined && left.version === wanted.version ? `the newer build of ${name(left)}` : name(left)}: \`bin/crib deploy ${title}\` gives it to both`;
    return [`handheld ${who} (${NAME[who]}) ${what}${behind}. Last visit ${news === undefined ? "never" : time(news.at)}${played}`];
  });
}
