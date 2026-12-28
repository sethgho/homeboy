import { afterAll, beforeAll, expect, test } from "bun:test";
import { Room } from "./room";

let room: Room;
beforeAll(async () => { room = await Room.open(); });
afterAll(() => room.close());

const slide = async (on: boolean): Promise<void> => { await room.page.locator("#handheld-2 [data-switch]").setChecked(on); };

test("START plays, pauses and goes on, SELECT opens the settings over the shelf and over a game, and the switch has the sound off", async () => {
  await room.shot("buttons-shelf");
  await room.press(2, "SELECT");
  await room.wait(300);
  await room.shot("buttons-shelf-select");
  await room.press(2, "SELECT");
  await room.wait(300);
  await slide(true);
  await room.until(2, "quiet", "true");
  await room.shot("buttons-shelf-switch");
  await slide(false);
  await room.until(2, "quiet", "false");
  await room.press(2, "START");
  await room.until(2, "playing", "MAZE");
  await room.wait(600);
  await room.press(2, "START");
  await room.until(2, "still", "true");
  await room.shot("buttons-game-start");
  await room.press(2, "START");
  await room.until(2, "still", "false");
  await slide(true);
  await room.until(2, "quiet", "true");
  await room.wait(100);
  await room.shot("buttons-game-switch");
  await room.press(2, "SELECT");
  await room.wait(300);
  await room.shot("buttons-game-select");
  // The settings are open, so START does not reach the pause of the game: it shows the buttons, and only a long B leaves that page.
  await room.press(2, "START");
  await room.wait(300);
  await room.shot("buttons-settings-start");
  expect(await room.read(2, "still")).toBe("false");
  await room.hold(2, "B", true);
  await room.wait(1200);
  await room.hold(2, "B", false);
  await room.press(2, "SELECT");
  await room.press(2, "START");
  await room.until(2, "still", "true");
  expect(await room.read(2, "playing")).toBe("MAZE");
}, 60_000);
