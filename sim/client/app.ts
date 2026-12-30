import { z } from "zod";
import { Air } from "./air";
import { readCart, type Cart } from "./cart";
import { type Workshop, Handheld, MENU, SELECT, START, SWITCH } from "./handheld";
import { MIDDLE, type Sticks } from "./game";
import { News } from "./news";
import { Speaker } from "./speaker";

const BUTTONS = [
  { name: "UP", bit: 1, keys: ["KeyW", "ArrowUp"] }, { name: "DOWN", bit: 2, keys: ["KeyS", "ArrowDown"] },
  { name: "LEFT", bit: 4, keys: ["KeyA", "ArrowLeft"] }, { name: "RIGHT", bit: 8, keys: ["KeyD", "ArrowRight"] },
  { name: "A", bit: 16, keys: ["KeyF", "Slash"] }, { name: "B", bit: 32, keys: ["KeyG", "Period"] },
  { name: "X", bit: 64, keys: ["KeyR", "Quote"] }, { name: "Y", bit: 128, keys: ["KeyT", "Semicolon"] },
  { name: "MENU", bit: MENU, keys: ["KeyQ", "Enter"] }, { name: "SELECT", bit: SELECT, keys: ["KeyE", "Backslash"] },
  { name: "START", bit: START, keys: ["KeyZ", "BracketRight"] },
] as const;

function find<T extends Element>(selector: string, kind: new () => T, inside: ParentNode = document): T {
  const found = inside.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`the page has no ${selector}`);
  return found;
}

const air = new Air();
const speaker = new Speaker();
const sound = find("#sound", HTMLInputElement);
sound.addEventListener("input", () => { speaker.on = sound.checked; });
/** The page asks for these only when somebody plays a game of the graphics chip. A pack stays in the store of the browser as long as it is the same. */
const workshop: Workshop = {
  engine: () => bytes("lens.wasm"),
  pack: (title) => bytes(`packs/${title.toLowerCase().replaceAll(" ", "")}`),
};

const handhelds = [1, 2].map((number, player) => {
  const box = find(`#handheld-${number}`, HTMLElement);
  const pen = find("canvas", HTMLCanvasElement, box).getContext("2d");
  if (pen === null) throw new Error("no canvas here");
  const handheld = new Handheld(number, pen, air, speaker, workshop);
  for (const { name, bit, keys } of BUTTONS) {
    const button = find(`[data-button="${name}"]`, HTMLButtonElement, box);
    const set = (on: boolean): void => {
      handheld.pad = on ? handheld.pad | bit : handheld.pad & ~bit;
      button.classList.toggle("held", on);
    };
    button.addEventListener("pointerdown", (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); set(true); });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(end, () => set(false));
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    window.addEventListener("keydown", (event) => { if (event.code === keys[player] && !event.metaKey && !event.ctrlKey) { event.preventDefault(); set(true); } });
    window.addEventListener("keyup", (event) => { if (event.code === keys[player]) set(false); });
    window.addEventListener("blur", () => set(false));
  }
  // The switch stays where it was put. At the start the sound is on.
  const slide = find('[data-switch]', HTMLInputElement, box);
  const slid = (): void => { handheld.pad = slide.checked ? handheld.pad | SWITCH : handheld.pad & ~SWITCH; };
  slide.addEventListener("change", slid);
  slid();
  return handheld;
});

/** The right stick of the first handheld: I, J, K and L. */
const looks = new Set<string>();
window.addEventListener("keydown", (event) => { if (!event.metaKey && !event.ctrlKey) looks.add(event.code); });
window.addEventListener("keyup", (event) => { looks.delete(event.code); });
window.addEventListener("blur", () => looks.clear());

/** The sticks of a pad at this computer, or else those keys. */
function sticks(): Sticks {
  const pad = navigator.getGamepads().find((one) => one !== null);
  const lean = (at: number): number => { const part = Math.round((pad?.axes[at] ?? 0) * 100); return Math.abs(part) < 15 ? 0 : part; };
  const key = (code: string): number => looks.has(code) ? 100 : 0;
  return pad === undefined || pad === null ? [MIDDLE[0], MIDDLE[1], key("KeyL") - key("KeyJ"), key("KeyK") - key("KeyI")] : [lean(0), lean(1), lean(2), lean(3)];
}

const near = find("#near", HTMLInputElement);
const loss = find("#loss", HTMLInputElement);
const speed = find("#speed", HTMLInputElement);
const readRadio = (): void => {
  air.near = near.checked;
  air.loss = loss.valueAsNumber / 100;
  air.speed = speed.valueAsNumber;
  find("#loss-is", HTMLElement).textContent = `${loss.value}%`;
  find("#speed-is", HTMLElement).textContent = `${speed.value} a second`;
};
[near, loss, speed].forEach((control) => control.addEventListener("input", readRadio));
readRadio();

async function bytes(path: string): Promise<Uint8Array<ArrayBuffer>> {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status} ${(await answer.text()).slice(0, 200)}`);
  return new Uint8Array(await answer.arrayBuffer());
}

let stocked = false;
async function takeBuild(): Promise<void> {
  const names = z.array(z.string()).parse(await (await fetch("carts")).json());
  const [shell, glass, carts] = await Promise.all([bytes("shell.wasm"), bytes("glass.wasm"), Promise.all(names.map(async (name): Promise<Cart> => readCart(await bytes(`carts/${name}`))))]);
  for (const handheld of handhelds) {
    await handheld.setShell(shell, glass);
    if (stocked) for (const cart of carts) await handheld.replace(cart);
  }
  // At the start each handheld has every other cart, so that there is something to give.
  if (!stocked) carts.forEach((cart, i) => handhelds[i % handhelds.length]?.put(cart));
  stocked = true;
}

const state = find("#build", HTMLElement);
let taken: Promise<void> = Promise.resolve();
new EventSource("news").addEventListener("message", (event) => {
  const news = News.parse(JSON.parse(String(event.data)));
  state.classList.toggle("bad", !news.ok);
  state.textContent = news.ok ? `Build ${news.turn}, ${news.ms} ms` : news.text;
  // A page that has nothing yet takes what the last good builds left, so one broken game does not leave the screens black.
  if (news.ok || !stocked) taken = taken.then(takeBuild);
});

let before = performance.now();
let owed = 0;
let steps = 0;
const STEP = 1000 / 60;
function tick(now: number): void {
  owed = Math.min(owed + now - before, STEP * 4);
  before = now;
  const [first] = handhelds;
  if (first !== undefined) first.sticks = sticks();
  // The handheld runs at 60 frames in a second, whatever this screen does.
  for (; owed >= STEP; owed -= STEP) {
    for (const handheld of handhelds) handheld.frame(Math.floor(now), STEP / 1000, owed < STEP * 2);
    steps += 1;
  }
  document.body.dataset["steps"] = String(steps);
  for (const handheld of handhelds) {
    const box = find(`#handheld-${handheld.number}`, HTMLElement);
    box.dataset["shelf"] = handheld.titles.join(",");
    box.dataset["phase"] = handheld.phase;
    box.dataset["playing"] = handheld.playing ?? "";
    box.dataset["still"] = String(handheld.still);
    box.dataset["quiet"] = String(handheld.quiet);
    find(".cost", HTMLElement, box).textContent = handheld.trouble || (handheld.cost && `A picture takes ${handheld.cost}`);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
