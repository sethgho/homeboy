/** The page about the two handhelds, for the operator. It has no buttons: it only shows. */
import { Hono } from "hono";
import { html, raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";
import { EVERY, type Health, type Kept, type Reading } from "./health";
import { PLAYERS } from "./home";
import { Handheld, NAME, type Store } from "./store";

const DAY = 24 * 3600_000;
/** A chart shows a week. */
const SHOWN = 7 * DAY;

export function ago(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const of = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"} ago`;
  return minutes < 1 ? "just now" : minutes < 60 ? of(minutes, "minute") : minutes < 48 * 60 ? of(Math.floor(minutes / 60), "hour") : of(Math.floor(minutes / 1440), "day");
}
/** True when the last look found it. */
const isHere = (at: number | undefined, now: number): boolean => at !== undefined && now - at < 2 * EVERY;
const gigabytes = (kilobytes: number): string => `${(kilobytes / 1024 / 1024).toFixed(1)} GB`;

/** The numbers of the last look, each with its name. */
function numbers(reading: Reading, wanted?: string): [name: string, value: string][] {
  const { pictures } = reading;
  const facts: [string, string | undefined][] = [
    ["Battery", reading.battery === undefined ? undefined : `${reading.battery}%${reading.power === undefined ? "" : `, ${reading.power.toLowerCase()}`}`],
    ["A picture", pictures === undefined ? undefined : `${pictures.mean.toFixed(1)} ms of 16.6`],
    ["Late pictures", pictures === undefined ? undefined : `${pictures.late} in ${pictures.seconds} s`],
    ["Processor", reading.heat === undefined ? undefined : `${reading.heat} °C`],
    ["Free memory", reading.memory === undefined ? undefined : `${Math.round(reading.memory / 1024)} MB`],
    ["Free on the card", reading.card === undefined ? undefined : gigabytes(reading.card)],
    ["Our programs", reading.programs === undefined ? undefined : reading.programs === wanted ? "newest version" : "a new version waits"],
    ["Awake since start", `${(reading.up / 3600).toFixed(1)} h`],
  ];
  return facts.filter((fact): fact is [string, string] => fact[1] !== undefined);
}

/** For `bin/crib health`. */
export function told(health: Health, store: Store, who: Handheld, now: number): string {
  const last = health.last(who);
  const faults = health.troubles().filter((one) => one.who === who).map(({ text, since }) => `\n  FAULT since ${new Date(since).toISOString()}: ${text}`).join("");
  if (last === undefined) return `handheld ${who} (${NAME[who]}): no look has found it yet${faults}`;
  const starts = last.reading.starts?.map(({ ms, made, there, pictures, game, version }) => {
    const name = `${game ?? "a game on the chip"}${version === undefined ? "" : ` ${version}`}`;
    if (ms === 0) return `\n  ${name} ended with no first picture, or it has an old engine`;
    return `\n  ${name} started in ${(ms / 1000).toFixed(1)} s: ${made} programs made, ${there} were there, ${pictures === undefined ? "no end seen" : `${pictures} pictures counted`}`;
  }).join("") ?? "";
  const drawn = health.drawn(who, now - SHOWN).map(({ game, version, mean, most, late, seconds }) => `\n  ${game}${version === undefined ? "" : ` ${version}`}: ${mean.toFixed(1)} ms a picture, at most ${most.toFixed(1)}, ${late} late in ${seconds} s`).join("");
  return `handheld ${who} (${NAME[who]}): seen ${ago(now - last.at)}${isHere(last.at, now) ? "" : " (off, asleep or on no Wi-Fi)"}; ${numbers(last.reading, store.version(who)?.hash).map(([name, value]) => `${name.toLowerCase()} ${value}`).join("; ")}${faults || "\n  no faults"}${starts}${drawn}`;
}

const [WIDE, HIGH, LEFT, BASE] = [640, 170, 40, 140];
/** The battery of a week. The line has a gap where no look found the handheld. */
function battery(kept: Kept[], now: number): HtmlEscapedString | Promise<HtmlEscapedString> | "" {
  const points = kept.flatMap(({ at, reading }) => reading.battery === undefined ? [] : [{ at, value: reading.battery }]);
  if (points.length < 2) return "";
  const x = (at: number): number => Math.round((LEFT + (at - (now - SHOWN)) / SHOWN * (WIDE - LEFT - 8)) * 10) / 10;
  const y = (value: number): number => Math.round((BASE - value / 100 * (BASE - 12)) * 10) / 10;
  const line = points.map(({ at, value }, i) => `${i === 0 || at - (points[i - 1]?.at ?? 0) > 3 * EVERY ? "M" : "L"}${x(at)} ${y(value)}`).join("");
  const days = Array.from({ length: 7 }, (_, i) => now - (6 - i) * DAY);
  return html`<figure data-points="${JSON.stringify(points.map(({ at, value }) => [x(at), y(value), at, value]))}">
<figcaption>Battery in the last seven days, in percent</figcaption>
<svg viewBox="0 0 ${WIDE} ${HIGH}" role="img" aria-label="The battery in the last seven days">
${[0, 50, 100].map((value) => html`<line class="grid" x1="${LEFT}" x2="${WIDE - 8}" y1="${y(value)}" y2="${y(value)}"/><text x="${LEFT - 8}" y="${y(value) + 4}" text-anchor="end">${value}</text>`)}
${days.map((at) => html`<text x="${x(at) - (WIDE - LEFT) / 14}" y="${BASE + 22}" text-anchor="middle">${new Date(at - DAY / 2).toLocaleDateString("en-US", { weekday: "short" })}</text>`)}
<path class="line" d="${line}"/><line class="cross" y1="12" y2="${BASE}" hidden/><circle class="dot" r="5" hidden/></svg><output hidden></output></figure>`;
}

const STYLE = raw(`:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0 auto;max-width:760px;padding:20px 16px 48px;background:#101010;color:#efefef;font:16px/1.45 system-ui,sans-serif}
h1{font-size:22px;margin:0}h2{font-size:19px;margin:0}section{background:#191919;border-radius:12px;padding:18px;margin-top:16px}p{margin:4px 0 0}.quiet,figcaption,dt,th{color:#a8a8a8}
dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:14px;margin:16px 0 0}dt{font-size:13px}dd{margin:0;font-weight:600}
.fault{border-left:3px solid #dc3c3d;padding-left:12px;margin-top:14px}.over{border-color:#555}.good::before{content:"✓ ";color:#0aac23}.fault b::before{content:"! ";color:#f18a59}.over b::before{content:"✓ ";color:#0aac23}
figure{margin:20px 0 0;position:relative}figcaption{font-size:13px;margin-bottom:6px}svg{display:block;width:100%;height:auto;touch-action:pan-y}text{fill:#a8a8a8;font-size:13px}.grid{stroke:#333}.line{fill:none;stroke:#338ced;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.cross{stroke:#777}.dot{fill:#338ced;stroke:#191919;stroke-width:2}
output{position:absolute;top:0;right:0;background:#2a2a2a;border-radius:6px;padding:3px 9px;font-size:13px}output b{margin-right:8px}[hidden]{display:none}
.wide{overflow-x:auto;margin-top:18px}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th{font-size:13px;font-weight:400;text-align:right;padding:4px 0 4px 14px}td{text-align:right;padding:6px 0 6px 14px;border-top:1px solid #2c2c2c}th:first-child,td:first-child{text-align:left;padding-left:0}`);
const SCRIPT = raw(`for(const f of document.querySelectorAll("figure")){const p=JSON.parse(f.dataset.points),s=f.querySelector("svg"),c=f.querySelector(".cross"),d=f.querySelector(".dot"),o=f.querySelector("output");
const show=e=>{const x=(e.clientX-s.getBoundingClientRect().left)/s.clientWidth*${WIDE};const b=p.reduce((a,q)=>Math.abs(q[0]-x)<Math.abs(a[0]-x)?q:a);c.setAttribute("x1",b[0]);c.setAttribute("x2",b[0]);d.setAttribute("cx",b[0]);d.setAttribute("cy",b[1]);
const v=document.createElement("b");v.textContent=b[3]+"%";o.replaceChildren(v,new Date(b[2]).toLocaleString([],{weekday:"short",hour:"numeric",minute:"2-digit"}));for(const n of [c,d])n.removeAttribute("hidden");o.hidden=false};
s.addEventListener("pointermove",show);s.addEventListener("pointerdown",show);s.addEventListener("pointerleave",()=>{for(const n of [c,d,o])n.setAttribute("hidden","")})}
setTimeout(()=>location.reload(),60000)`);

export function makePage(store: Store, health: Health, clock = Date.now): Hono {
  const app = new Hono();
  app.get("/", (c) => {
    const now = clock();
    const faults = health.troubles(now - SHOWN);
    const fault = (who: Handheld) => faults.filter((one) => one.who === who).map(({ text, since, until }) => html`<div class="fault${until === null ? "" : " over"}"><b>${text}</b><p class="quiet">${until === null ? now - since < 60_000 ? "Since just now" : `For ${ago(now - since).replace(" ago", "")}` : `Over, ${ago(now - until)}`}</p></div>`);
    const one = (who: Handheld) => {
      const last = health.last(who);
      const drawn = health.drawn(who, now - SHOWN);
      const good = last !== undefined && !faults.some((trouble) => trouble.who === who && trouble.until === null);
      return html`<section><h2>${NAME[who]}, the ${PLAYERS[who].body} one</h2>
<p class="quiet">${last === undefined ? "No look has found it yet. It is off, asleep or on no Wi-Fi." : isHere(last.at, now) ? `On, and reached ${last.place === "home" ? "at home" : "away from home"}` : `Off, asleep or on no Wi-Fi. Last seen ${ago(now - last.at)}`}</p>
${good ? html`<p class="good">No faults</p>` : ""}${fault(who)}
${last === undefined ? "" : html`<dl>${numbers(last.reading, store.version(who)?.hash).map(([name, value]) => html`<div><dt>${name}</dt><dd>${value}</dd></div>`)}</dl>`}
${battery(health.since(who, now - SHOWN), now)}
${drawn.length === 0 ? "" : html`<div class="wide"><table><tr><th>Time for a picture, in ms</th><th>mean</th><th>most</th><th>late</th></tr>${drawn.map(({ game, version, mean, most, late }) => html`<tr><td>${game}${version === undefined ? "" : ` ${version}`}</td><td>${mean.toFixed(1)}</td><td>${most.toFixed(1)}</td><td>${late}</td></tr>`)}</table></div>`}</section>`;
    };
    const { round } = health;
    const stopped = round === undefined || now - round > 3 * EVERY;
    c.header("cache-control", "no-store");
    return c.html(html`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The handhelds</title><style>${STYLE}</style></head><body>
<h1>The handhelds</h1><p class="${stopped ? "" : "quiet"}">${stopped ? "The looks have stopped. These numbers are old." : `The crib looks every five minutes. The last look was ${ago(now - round)}.`}</p>
${Handheld.options.map(one)}<script>${SCRIPT}</script></body></html>`);
  });
  return app;
}
