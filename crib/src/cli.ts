/** The crib for the one who looks after it. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { Builders } from "./builders";
import { names, release } from "./games";
import { Hands } from "./hands";
import { EVERY, Health } from "./health";
import { ago, told } from "./page";
import { leftOut, PROGRAMS, states, told as toldState } from "./state";
import { waiting } from "./waits";
import { Handheld, NAME, Store, Title, versionOf } from "./store";
import { Talk, type Place } from "./talk";

const USE = `bin/crib deploy <TITLE>          the build of a game for everybody who has it. It ends at once, the handhelds take it when they are awake, and its builder hears when it is there: docs/deploy.md
bin/crib deploy programs [1|2]   our own programs, as bin/device built them
bin/crib state [TITLE|programs]  what each handheld must have and what it has. It asks no handheld. With no title: all that is not there yet, and the words of the players that wait for an answer
bin/crib news                    what each handheld said at its last visit
bin/crib health [late]           how each handheld is, from the look every five minutes. With late: only if the looks stopped, and then it ends with 1
bin/crib put <1|2|both> <TITLE>  a game of build/handheld/carts, or of build/retro, for a handheld that does not have it yet
bin/crib labels <FOLDER> <TITLE>...  keeps these labels of a folder, <TITLE>.label, and each handheld gets those of its games at its next visit: docs/menu.md
bin/crib refresh                 the carts on the lists again, as bin/device built them now
bin/crib talk <1|2|TITLE>        the last of what was said: by a player and Homeboy about his handheld, or about a game
bin/crib say <1|2|TITLE> '...'   says something on the screen of a handheld, or of everybody who has the game
bin/crib tell <TITLE> '...'      gives words to the builder of a game, and starts it when there is none
bin/crib do <1|2> '...'          runs a script on a handheld that is on the home Wi-Fi, as root, and brings back what it said
bin/crib install <1|2|both>      puts the version of the list in now, and says if it proved itself: bin/push
bin/crib press <1|2> <step>...   presses buttons and takes pictures: bin/press
bin/crib wifi <1|2|both>         gives a handheld the networks that the crib knows: bin/wifi
bin/crib link both               gives both the key that they have for each other
bin/crib fresh <1|2|both>        no best scores, as new for its player: bin/fresh
bin/crib ticket                  a word that gets the key one time, for bin/cable`;

const store = new Store();
const talk = new Talk(store.folder);
const hands = new Hands(store, talk);
const built = process.env.CRIB_BUILD ?? join(import.meta.dir, "../../build");
/** From bin/device, or a game of an old machine from bin/retro. */
const cart = (title: string) => { const old = join(built, "retro", `${title}.run`); return Bun.file(existsSync(old) ? old : join(built, "handheld/carts", `${title}.run`)); };
const fail = (why: string): never => { console.error(why); process.exit(1); };
const game = (name: string): string => Title.safeParse(name).success ? name : fail(`${name} is no title of a game: capitals, digits and -, 16 at most, and not HOMEBOY`);
/** A handheld, or a game that somebody has: else a wrong letter begins a talk that nobody reads. */
const place = (name: string): Place => Handheld.safeParse(name).success || store.holders(name).length > 0 ? name : fail(`no handheld has a game ${name}`);
const each = (who: string): Handheld[] => who === "both" ? [...Handheld.options] : [Handheld.parse(who)];
/** Ends when all of it is through the pipe. */
const say = (text: string): Promise<void> => new Promise((done) => { process.stdout.write(text, () => done()); });
const AWAY = "the handheld did not answer: it sleeps, or it is not on the Wi-Fi";
const [todo, who, name] = process.argv.slice(2);

if (todo === "ticket") console.log(store.ticket());
// From bin/wifi: `who` is the file that the form of bb wrote. bb puts one pair of quotes around the text as it is, and Bun would read a $ in it as a name.
else if (todo === "join" && who !== undefined) {
  const lines = (await Bun.file(who).text()).split("\n").map((line) => /^(\w+)=(.*)$/.exec(line)).filter((found) => found !== null);
  const values = Object.fromEntries(lines.map(([, word, value = ""]) => [word, value.replace(/^(['"])(.*)\1$/, "$2")]));
  const form = z.object({ HOMEBOY_WIFI_NAME: z.string().min(1), HOMEBOY_WIFI_PASSWORD: z.string().min(8) }).safeParse(values);
  if (!form.success) { console.error("the name or the password is missing or too short"); process.exit(1); }
  store.joinWifi(form.data.HOMEBOY_WIFI_NAME, form.data.HOMEBOY_WIFI_PASSWORD);
  console.log("the crib has the home Wi-Fi");
}
else if (todo === "news") {
  for (const number of Handheld.options) {
    const news = store.news(number);
    const listed = store.shelf(number).map((cart) => cart.title).join(" ");
    const wanted = store.version(number);
    const programs = news === undefined || wanted === undefined ? "" : `; our programs: ${news.programs === wanted.hash ? "up to date" : news.bad === wanted.hash ? "the new version did not work there, and the old one is back" : "a new version waits"}`;
    console.log(`handheld ${number}: ${news === undefined ? "no visit yet" : `visit ${news.at}, battery ${news.battery}%, ${Math.round(news.free / 1024)} MB free, has ${news.has.map((cart) => cart.title).join(" ")}`}; list: ${listed || "nothing"}${programs}`);
  }
} else if (todo === "health") {
  const health = new Health(store, async () => undefined, async () => undefined);
  const { round } = health;
  const stopped = round === undefined || Date.now() - round > 3 * EVERY;
  if (stopped) console.log(`the crib does not look at the handhelds: the last look was ${round === undefined ? "never" : ago(Date.now() - round)}`);
  if (who !== "late") for (const number of Handheld.options) console.log(told(health, store, number, Date.now()));
  health.close();
  process.exit(stopped ? 1 : 0);
} else if (todo === "put" && who !== undefined && name !== undefined) {
  const title = game(name);
  if (!(await cart(title).exists())) fail(`no cart ${title}: run bin/device first`);
  const bytes = await cart(title).bytes();
  for (const number of each(who)) {
    const { version } = store.put(number, title, bytes);
    console.log(`handheld ${number} gets ${title} version ${version}: now when it is awake on the home Wi-Fi, or else when it is there again`);
  }
} else if (todo === "state") {
  const title = who === undefined || who === PROGRAMS ? who : game(who);
  const time = (at: string): string => new Date(at).toLocaleString("sv").slice(5, 16);
  const all = Handheld.options.flatMap((number) => states(store, number).map((state) => ({ ...state, left: leftOut(store, number, state.title) !== undefined })));
  const open = title === undefined ? [...new Set(all.filter(({ is, left }) => left || (is !== "has" && is !== "newer")).map((one) => one.title))] : [title];
  if (title !== undefined && !all.some((one) => one.title === title)) fail(`no handheld must have ${title}`);
  for (const one of open) {
    const wanted = all.filter((state) => state.title === one).map((state) => state.wanted).reduce((a, b) => (a.since ?? "") >= (b.since ?? "") ? a : b);
    console.log([`${one}: wanted ${wanted.version ?? wanted.hash.slice(0, 8)}${wanted.since === undefined ? "" : ` since ${time(wanted.since)}`}`, ...toldState(store, one, time)].join("\n  "));
  }
  if (title === undefined) for (const number of Handheld.options) if (store.misses(number) !== undefined) console.log(`handheld ${number} (${NAME[number]}) gets labels for its cartridges when it is awake on a Wi-Fi`);
  for (const line of waiting(store, talk)) if (title === undefined || line.startsWith(`${title}: `)) console.log(line);
  if (title === undefined) console.log(open.length === 0 ? "each handheld has all that it must have" : "each handheld has all the rest");
} else if (todo === "deploy" && who === PROGRAMS) {
  const file = Bun.file(join(built, "handheld.tgz"));
  if (!(await file.exists())) fail("nothing built: run bin/device first");
  const bytes = await file.bytes();
  for (const number of each(name ?? "both")) console.log(`handheld ${number} gets version ${store.update(number, bytes).hash.slice(0, 8)} when it is awake on a Wi-Fi and nobody plays`);
} else if (todo === "deploy" && who !== undefined) {
  const title = game(who);
  if (store.holders(title).length === 0) fail(`no handheld has ${title}, so nobody gets it. For the first time: bin/crib put <1|2|both> ${title}`);
  if (!(await cart(title).exists())) fail(`no cart ${title}: run bin/device first`);
  const holders = release(store, talk, title, await cart(title).bytes(), undefined, new Date().toISOString());
  console.log(`${names(holders)} (handheld ${holders.join(" and ")}) ${holders.length === 1 ? "gets" : "get"} ${title} version ${store.newest(title)?.version}: now when awake on a Wi-Fi, or else when there again. Do not wait for it: the crib tells you, and bin/crib state ${title} says how far it is`);
} else if (todo === "labels" && who !== undefined) {
  // Only those that somebody names: the folder can have old ones of other games.
  const titles = process.argv.slice(4);
  const fresh = store.keepLabels(await Promise.all(titles.map(async (title) => ({ title, bytes: await Bun.file(join(who, `${title}.label`)).bytes() }))));
  console.log(fresh.length === 0 ? `the crib has all ${titles.length} already` : `new: ${fresh.join(" ")}`);
} else if (todo === "refresh") {
  // Else a visit brings an older build back over a newer one that came by the cable.
  for (const title of new Set(Handheld.options.flatMap((number) => store.shelf(number).map((one) => one.title)))) {
    const listed = Handheld.options.filter((number) => store.shelf(number).some((one) => one.title === title));
    if (!(await cart(title).exists())) continue;
    const bytes = await cart(title).bytes();
    // A builder can have given a newer version since the build in this folder.
    if (versionOf(bytes) >= (store.newest(title)?.version ?? 0)) release(store, talk, title, bytes, listed);
  }
} else if (todo === "talk" && who !== undefined) {
  for (const line of talk.lines(place(who)).slice(-30)) console.log(`${line.at.slice(0, 16)} ${line.from === "1" || line.from === "2" ? NAME[line.from] : line.from}: ${line.text}`);
} else if (todo === "say" && who !== undefined && name !== undefined) {
  const line = talk.add(place(who), "homeboy", name);
  const player = Handheld.safeParse(who);
  console.log(line === undefined ? "there are no words in it that the screen can show" : `${names(player.success ? [player.data] : store.holders(who))} can read it when on the Wi-Fi: ${line.text}`);
} else if (todo === "tell" && who !== undefined && name !== undefined) {
  await new Builders(store).fromHomeboy(game(who), name).catch((error: unknown) => fail(`the builder of ${who} does not have the words: ${error instanceof Error ? error.message : String(error)}`));
  console.log(`the builder of ${who} has it`);
} else if (todo === "do" && who !== undefined && name !== undefined) {
  const done = await hands.run(Handheld.parse(who), name);
  if (done === undefined) { console.error(AWAY); process.exit(1); }
  await say(done.out);
  process.exit(done.code);
} else if (todo === "press" && who !== undefined && name !== undefined) {
  const done = await hands.press(Handheld.parse(who), process.argv.slice(4), process.env.ANYWAY === "1");
  if (done === undefined) { console.error(AWAY); process.exit(1); }
  await say(done.out);
  process.exit(done.code);
} else if (todo === "install" && who !== undefined) {
  const ends = await Promise.all(each(who).map(async (number) => ({ number, ...await hands.install(number) })));
  for (const { number, said } of ends) console.log(`handheld ${number} ${said}`);
  process.exit(ends.every(({ good }) => good) ? 0 : 1);
} else if ((todo === "wifi" || todo === "link" || todo === "fresh") && who !== undefined) {
  const ends = await Promise.all(each(who).map(async (number) => ({ number, done: await hands[todo](number) })));
  for (const { number, done } of ends) console.log(`handheld ${number}: ${done?.out.trim() ?? AWAY}`);
  process.exit(ends.every(({ done }) => done?.code === 0) ? 0 : 1);
} else { console.error(USE); process.exit(2); }
