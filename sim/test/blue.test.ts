/** The page "Bluetooth" of the menu, with the stand-in radio of the simulator. In the browser the test only finds out that nothing breaks: the page is a picture, so SHOTS=<folder> keeps pictures for eyes. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { Blue } from "../client/blue";
import { Room } from "./room";

let room: Room;
beforeAll(async () => { room = await Room.open(); });
afterAll(() => room.close());

test("the page of the simulator goes from the settings to headphones that are on", async () => {
  await room.press(1, "SELECT");
  // The row Bluetooth is the second one from the end.
  await room.press(1, "UP");
  await room.press(1, "UP");
  await room.wait(300);
  await room.shot("blue-row");
  await room.press(1, "A");
  await room.wait(700);
  await room.shot("blue-looks");
  await room.wait(1500);
  await room.shot("blue-near");
  await room.press(1, "A");
  await room.wait(500);
  await room.shot("blue-joins");
  await room.wait(3000);
  await room.shot("blue-on");
  await room.press(1, "A");
  await room.wait(300);
  await room.shot("blue-list");
  await room.press(1, "B");
  await room.wait(300);
  await room.shot("blue-row-on");
}, 60_000);

test("the stand-in radio answers as device/blue.sh", () => {
  const blue = new Blue();
  expect(blue.look(0, 0)).toEqual({ on: "", near: undefined, told: "" });
  expect(blue.look(1000, 1).near).toBeUndefined();
  expect(blue.look(2000, 1).near?.split("\n")[0]).toBe("02:00:00:00:00:01 88 - 5265642053747564696f");
  blue.ask(2000, "7 join 02:00:00:00:00:01\n");
  expect(blue.look(2100, 2).told).toBe("7 joins\n");
  const after = blue.look(5000, 2);
  expect(after.told).toBe("7 on\n");
  expect(after.on).toBe("02:00:00:00:00:01 5265642053747564696f\n");
  expect(after.near).toContain("02:00:00:00:00:01 88 m ");
  blue.ask(5000, "8 join 02:00:00:00:00:03\n");
  expect(blue.look(9000, 2).told).toBe("8 no\n");
  blue.ask(9000, "9 leave 02:00:00:00:00:01\n");
  expect(blue.look(9900, 1)).toMatchObject({ on: "", told: "9 left\n" });
  blue.ask(9900, "10 forget 02:00:00:00:00:04\n");
  blue.look(10900, 1);
  expect(blue.look(11000, 1).near).not.toContain("02:00:00:00:00:04");
});
