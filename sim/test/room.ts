/** The simulator in a real browser, for one test file. Each file has its own, so that the files can run at the same time. Set SHOTS to keep pictures. */
import { Glob } from "bun";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { makeApp } from "../src/app";

const LIMIT = 20_000;

function browserProgram(): string {
  const cache = join(homedir(), ".cache/ms-playwright");
  const found = process.env.BROWSER ?? [...new Glob("chromium_headless_shell-*/*/*headless*shell").scanSync({ cwd: cache, absolute: true })][0];
  if (found === undefined) throw new Error("no browser: set BROWSER to its program");
  return found;
}

export class Room {
  private constructor(readonly page: Page, private readonly end: () => Promise<void>) {}

  /** `games` are those of the page, and `last` is the title of the last one on the second handheld, or of the only one on the first. */
  static async open(games = ["catch", "maze"], who = 2, last = "MAZE"): Promise<Room> {
    const news = { turn: 1, ok: true, ms: 0, text: "" };
    const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: makeApp({ last: () => news, listen: () => () => undefined }, games).fetch });
    const browser = await chromium.launch({ executablePath: browserProgram(), args: ["--enable-unsafe-swiftshader"] });
    const page = await browser.newPage({ viewport: { width: 1000, height: 560 } });
    page.on("pageerror", (error) => { throw error; });
    await page.addInitScript(() => { Element.prototype.setPointerCapture = () => undefined; });
    await page.goto(`http://127.0.0.1:${server.port}/`);
    const room = new Room(page, async () => { await browser.close(); await server.stop(true); });
    await room.until(who, "shelf", last);
    return room;
  }

  close(): Promise<void> { return this.end(); }

  hold(who: number, button: string, on: boolean): Promise<void> { return this.touch(who, button, [on]); }

  /** A tap is as short as it can be. On a computer with much to do a picture takes half a second, and a button that is down for some of them says its step again. */
  press(who: number, button: string): Promise<void> { return this.touch(who, button, [true, false]); }

  /** Puts the button down or up, each time until the handheld made a step with it. */
  private touch(who: number, button: string, ways: boolean[]): Promise<void> {
    return this.page.locator(`#handheld-${who} [data-button="${button}"]`).evaluate(async (key, all) => {
      for (const on of all) {
        const { steps } = document.body.dataset;
        key.dispatchEvent(new PointerEvent(on ? "pointerdown" : "pointerup", { pointerId: 1, bubbles: true, cancelable: true }));
        while (document.body.dataset["steps"] === steps) await new Promise((done) => requestAnimationFrame(done));
      }
    }, ways);
  }

  wait(ms: number): Promise<void> { return this.page.waitForTimeout(ms); }

  read(who: number, what: "shelf" | "playing" | "phase" | "still" | "quiet"): Promise<string | null> { return this.page.locator(`#handheld-${who}`).getAttribute(`data-${what}`); }

  async until(who: number, what: "shelf" | "playing" | "phase" | "still" | "quiet", value: string): Promise<void> {
    await this.page.locator(`#handheld-${who}[data-${what}="${value}"]`).waitFor({ timeout: LIMIT });
  }

  /** Gives the picked game to the friend: A opens its page, and the row under PLAY gives it. The row is there when the friend is near, so try until he is. */
  async give(who: number): Promise<void> {
    const end = Date.now() + LIMIT;
    while ((await this.read(who, "phase")) === "idle") {
      if (Date.now() > end) throw new Error("the handheld gives nothing");
      for (const button of ["A", "DOWN", "A"]) { await this.press(who, button); await this.wait(60); }
      if ((await this.read(who, "phase")) === "idle") { await this.press(who, "B"); await this.wait(60); }
    }
  }

  /** A question does not hear the buttons at once, so press until it is answered. */
  async answer(who: number, button: string, phase: string): Promise<void> {
    const end = Date.now() + LIMIT;
    while ((await this.read(who, "phase")) === phase) {
      if (Date.now() > end) throw new Error(`the handheld stays at ${phase}`);
      await this.press(who, button);
    }
  }

  async shot(name: string): Promise<void> { if (process.env.SHOTS !== undefined) await this.page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) }); }
}
