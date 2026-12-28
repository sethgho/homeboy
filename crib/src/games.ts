/** How a game comes to its holders. docs/game-threads.md has the rules. */
import { Handheld, NAME, newsOf, Title, versionOf, type News, type Store } from "./store";
import type { Talk } from "./talk";

/** Sam and Alex. */
export const names = (who: Handheld[]): string => who.map((one) => NAME[one]).join(" and ");

/** Puts a build on the lists of these handhelds. The talk says what is new when one of them did not have this version yet. */
export function release(store: Store, talk: Talk, title: string, bytes: Uint8Array, to = store.holders(title), deployed?: string): Handheld[] {
  const version = versionOf(bytes);
  const known = store.newest(title)?.version ?? 0;
  const fresh = to.some((who) => (store.shelf(who).find((cart) => cart.title === title)?.version ?? known) < version);
  for (const who of to) store.put(who, title, bytes, deployed);
  if (fresh) talk.add(title, "note", [`Version ${version}`, newsOf(bytes)].filter((part) => part !== "").join(": "));
  return to;
}

/** A handheld is here with its shelf. What it got from its friend goes on its list, so that it gets the newest version now and each one after it. */
export function arrive(store: Store, talk: Talk, who: Handheld, has: News["has"]): void {
  const before = store.games(who);
  const listed = store.shelf(who).map((cart) => cart.title);
  for (const { title } of has) {
    const newest = Title.safeParse(title).success && !listed.includes(title) ? store.newest(title) : undefined;
    if (newest === undefined) continue;
    store.list(who, newest);
    if (!before.includes(title)) talk.add(title, "note", `${NAME[who]} has this game now`);
  }
}
