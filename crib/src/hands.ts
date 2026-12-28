/** What the one who looks after the handhelds does with them over the home Wi-Fi: the same as `bin/cable` does through a computer with the cable. */
import { mask } from "./mask";
import type { Handheld, Store } from "./store";
import { type Done, JOB_LASTS, type Talk } from "./talk";

const HOME = "/mnt/SDCARD/homeboy";
/** 0 when somebody plays: a game runs, or a button went down in the last two minutes that was not one of bin/press. */
const PLAYS = `plays() {
  for cart in ${HOME}/shelf/*.run ${HOME}/older/*.run; do ! pidof "$(basename "$cart")" > /dev/null || return 0; done
  pressed=$(date -r /tmp/homeboy-pressed +%s 2> /dev/null || echo 0); ours=$(date -r /tmp/homeboy-remote +%s 2> /dev/null || echo 0)
  [ $(($(date +%s) - pressed)) -lt 120 ] && [ "$pressed" -gt $((ours + 2)) ]
}
`;

export class Hands {
  constructor(private readonly store: Store, private readonly talk: Talk) {}

  /** Runs a script as root and waits for its end. Undefined when the handheld does not answer. */
  async run(who: Handheld, script: string, wait = JOB_LASTS): Promise<Done | undefined> {
    const { id } = this.talk.order(who, script);
    const until = Date.now() + wait;
    let done = this.talk.done(who, id);
    while (done === undefined && Date.now() < until) { await Bun.sleep(100); done = this.talk.done(who, id); }
    if (done === undefined) this.talk.drop(who, id);
    return done;
  }

  /** Puts the version of the list in now, with no wait for a quiet time, and says how that ended. */
  async install(who: Handheld): Promise<{ good: boolean; said: string }> {
    const version = this.store.version(who);
    if (version === undefined) return { good: false, said: "no version is on its list" };
    const away = { good: false, said: "does not answer: it sleeps, or it is away. The version goes in by itself later" };
    const first = await this.run(who, `${PLAYS}
      is() { [ "$(cat ${HOME}/$1/version 2> /dev/null)" = ${version.hash} ]; }
      is programs && { echo there; exit; }
      is new || { sh /tmp/handheld/visit.sh ${who} > /tmp/homeboy-install.log 2>&1; }
      # The handheld can be on a visit of its own already, and then ours ends at once.
      n=0; while [ -d /tmp/homeboy-visit/on ] && [ $n -lt 40 ]; do sleep 1; n=$((n + 1)); done
      # With nobody at it, the handheld begins by itself as soon as the version is there.
      { [ -d /tmp/homeboy-installs ] && is next; } || is programs && { echo goes; exit; }
      is new || { [ "$(cat ${HOME}/bad 2> /dev/null)" = ${version.hash} ] && echo bad || { echo missing; tail -3 /tmp/homeboy-install.log; }; exit; }
      plays && { echo plays; exit; }
      echo goes
      ( sleep 1; sh /tmp/handheld/install.sh ${HOME}/new ) > /tmp/homeboy-install.log 2>&1 < /dev/null &`);
    // With nobody at it, the handheld can begin by itself in the middle of our job, and that ends the job.
    if (first === undefined && (await this.run(who, "true", 30_000)) === undefined) return away;
    const said = first?.out.trim() ?? "goes";
    if (said === "there") return { good: true, said: "has this version already" };
    if (said === "bad") return { good: false, said: "this version did not work here before, so it does not go in" };
    if (said === "plays") return { good: true, said: "somebody plays. The version is on the card, and it goes in two minutes after the last press" };
    if (said !== "goes") return { good: false, said };
    const until = Date.now() + 100_000;
    while (Date.now() < until) {
      await Bun.sleep(3000);
      const now = await this.run(who, `cd ${HOME}; echo "$(cat programs/version) $(cat bad 2> /dev/null)"; [ ! -e trial ] || echo trial; [ ! -e unheard ] || echo unheard`, 15_000);
      if (now === undefined) continue;
      if (now.out.includes(`${version.hash} `) && now.out.startsWith(version.hash) && !/trial|unheard/.test(now.out)) return { good: true, said: "runs it. It proved itself, and it reaches the crib" };
      if (now.out.split("\n")[0]?.endsWith(version.hash) === true && !now.out.startsWith(version.hash)) return { good: false, said: "the version did not work, and the one before it is back" };
    }
    return { good: false, said: "gave no proof in time. When the version does not work, the one before it comes back by itself" };
  }

  /** Presses buttons and takes pictures, with the steps of host/remote. `out` has what it said, and the pictures behind SHOTS. */
  async press(who: Handheld, steps: string[], anyway: boolean): Promise<Done | undefined> {
    const wrong = steps.find((step) => !/^[A-Za-z0-9:+_-]+$/.test(step));
    if (wrong !== undefined) return { code: 2, out: `not a step: ${wrong}\n` };
    // A picture presses nothing, so it comes also when somebody plays. Then the last press stays the one of the player: PLAYS looks at homeboy-remote.
    const looks = steps.every((step) => /^(shot|wait|cost):|^cost$/.test(step));
    // The steps can take longer than a job, so they run beside it, and the next jobs wait for them.
    const first = await this.run(who, `${PLAYS}
      ${anyway || looks ? "" : "! plays || { echo 'somebody plays, so nothing was pressed. ANYWAY=1 presses all the same'; exit 1; }"}
      rm -rf /tmp/shots; mkdir -p /tmp/shots; cd /tmp/shots
      ( /tmp/handheld/remote ${steps.join(" ")} > said 2>&1; echo "done $?" >> said; ${looks ? "" : "touch /tmp/homeboy-remote; "}tar czf shots.tgz *.ppm; touch over ) > /dev/null 2>&1 < /dev/null &`);
    if (first === undefined || first.code !== 0) return first;
    // An answer of a handheld has a million letters at most: about ten pictures.
    for (let i = 0; i < 8; i++) {
      const next = await this.run(who, `cd /tmp/shots; n=0; until [ -e over ]; do n=$((n + 1)); [ $n -lt 400 ] || exit 9; sleep 0.1; done
        cat said; ls | grep -q ppm && { echo SHOTS; base64 < shots.tgz; }; cd /tmp; rm -rf /tmp/shots`);
      if (next === undefined || next.code !== 9) return next;
    }
    return { code: 1, out: "the steps take too long\n" };
  }

  /** The networks that the crib knows. A handheld gets a new one while it is still on the old one. */
  async wifi(who: Handheld): Promise<Done | undefined> {
    const wifi = this.store.wifi();
    if (wifi === undefined) return { code: 1, out: "the crib does not know the home Wi-Fi\n" };
    const { salt, hex } = mask(this.store.key(), wifi);
    return this.run(who, `cd ${HOME} && umask 077 && sh /tmp/handheld/unmask.sh ${salt} ${hex} > wifi.part && grep -q '^network={' wifi.part && sync && mv wifi.part wifi && sync && echo 'has the home Wi-Fi' || { rm -f wifi.part; echo 'did NOT get the Wi-Fi'; exit 1; }`);
  }

  /** The key of the link. Give it to both, because with two keys they do not hear each other. It counts from the next start of the menu. */
  async link(who: Handheld): Promise<Done | undefined> {
    const { salt, hex } = mask(this.store.key(), `${this.store.linkKey()}\n`);
    return this.run(who, `cd ${HOME} && umask 077 && sh /tmp/handheld/unmask.sh ${salt} ${hex} > key.part && grep -qE '^[0-9a-f]{32}$' key.part && cp key.part /tmp/homeboy.key && sync && mv key.part key && sync && echo 'has the key of the link' || { rm -f key.part; echo 'did NOT get the key'; exit 1; }`);
  }

  /** As new for its player: the best scores of our tests go into a folder of their own. */
  async fresh(who: Handheld): Promise<Done | undefined> {
    return this.run(who, `${PLAYS}
      ! plays || { echo 'somebody plays'; exit 1; }
      cd ${HOME} || exit 1
      n=1; while [ -e "kept-$n" ]; do n=$((n + 1)); done
      [ ! -d kept ] || mv kept "kept-$n"; mkdir -p kept; rm -f bad; sync
      echo "no scores; what was there is in kept-$n"`);
  }
}
