import { afterAll, beforeAll, expect, test } from "bun:test";
import { Room } from "./room";

let room: Room;
beforeAll(async () => { room = await Room.open(); });
afterAll(() => room.close());

test("no means no", async () => {
  await room.give(1);
  await room.until(2, "phase", "asked");
  await room.answer(2, "B", "asked");
  await room.until(1, "phase", "refused");
  await room.press(1, "A");
  await room.until(1, "phase", "idle");
  expect(await room.read(2, "shelf")).toBe("MAZE");
});

test("a give that goes out of range stops and gives nothing", async () => {
  await room.page.locator("#speed").fill("5");
  await room.give(1);
  await room.until(2, "phase", "asked");
  await room.answer(2, "A", "asked");
  await room.until(1, "phase", "giving");
  await room.shot("on-its-way");
  await room.page.locator("#near").uncheck();
  await Promise.all([1, 2].map((who) => room.page.locator(`#handheld-${who}[data-phase="lost"]`).waitFor({ timeout: 9000 })));
  await room.shot("lost");
  await room.answer(2, "A", "lost");
  expect(await room.read(2, "shelf")).toBe("MAZE");
});
