/** What bin/press may do while somebody plays, with a small program in the place of the remote. */
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hands } from "../src/hands";
import { Store } from "../src/store";
import { Talk } from "../src/talk";

test("a picture comes also when somebody plays, and a press does not", async () => {
  const folder = mkdtempSync(join(tmpdir(), "hands-"));
  const talk = new Talk(folder);
  const hands = new Hands(new Store(folder), talk);
  /** The first script of a press, taken away with an end that stops it. */
  const script = async (steps: string[], anyway = false): Promise<string> => {
    const ends = hands.press("1", steps, anyway);
    const job = talk.job("1");
    if (job === undefined) throw new Error("no job");
    talk.finish("1", job.id, { code: 1, out: "" });
    await ends;
    return job.script;
  };
  const guards = (text: string): boolean => text.includes("! plays ||");
  for (const steps of [["shot:x"], ["wait:300", "shot:x", "cost:1000"]]) {
    expect(guards(await script(steps))).toBe(false);
    // Else the next one would not know the press of the player any more.
    expect(await script(steps)).not.toContain("touch /tmp/homeboy-remote");
  }
  for (const steps of [["A"], ["shot:x", "LEFT:500"], ["lag:DOWN"]]) expect(guards(await script(steps))).toBe(true);
  expect(await script(["A"])).toContain("touch /tmp/homeboy-remote");
  expect(guards(await script(["A"], true))).toBe(false);
});
