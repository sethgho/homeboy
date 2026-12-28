import { afterAll, beforeAll, expect, test } from "bun:test";
import { Room } from "./room";

let room: Room;
beforeAll(async () => { room = await Room.open(); });
afterAll(() => room.close());

test("a friend in a game gets a cart, keeps it and plays it", async () => {
  await room.page.locator("#loss").fill("30");
  await room.press(2, "START");
  await room.until(2, "playing", "MAZE");
  await room.until(1, "phase", "idle");
  await room.give(1);
  await room.until(2, "phase", "asked");
  await room.shot("asked");
  expect(await room.read(2, "shelf")).toBe("MAZE");
  await room.answer(2, "A", "asked");
  await room.until(2, "phase", "taken");
  await room.until(1, "phase", "given");
  await room.shot("taken");
  await room.answer(2, "A", "taken");
  await room.until(2, "shelf", "MAZE,CATCH");
  // MENU opens the panel, and its last row ends the game.
  await room.press(2, "MENU");
  await room.wait(400);
  await room.shot("panel");
  await room.press(2, "UP");
  await room.press(2, "A");
  await room.until(2, "playing", "");
  await room.wait(400);
  await room.press(2, "START");
  await room.until(2, "playing", "CATCH");
  await room.hold(2, "RIGHT", true);
  await room.shot("plays-it");
}, 90_000);
