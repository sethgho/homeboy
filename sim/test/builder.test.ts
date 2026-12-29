import { expect, test } from "bun:test";
import { isCode, needs } from "../src/builder";

test("a build makes no more than the change needs", () => {
  expect(needs(["samples/catch/catch.blood"])).toEqual(["catch"]);
  expect(needs(["samples/catch/catch.blood", "shell/draw.blood", "shell/shell.blood"])).toEqual(["catch", "shell"]);
});

test("a change in a shared package builds everything", () => {
  expect(needs(["samples/catch/catch.blood", "pkg/pixels/pixels.blood"])).toEqual([]);
});

test("the compiler's store and a file beside the games are no games", () => {
  expect(["samples/catch/catch.blood", "shell/draw.blood", "pkg/pixels/pixels.blood"].filter(isCode)).toHaveLength(3);
  expect(["carts/.blood", "carts/.blood/store-main/one.blood", "samples/catch/.blood", "samples/loose.blood", "samples/catch/catch.ts"].filter(isCode)).toEqual([]);
});
