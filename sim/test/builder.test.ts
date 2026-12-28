import { expect, test } from "bun:test";
import { needs } from "../src/builder";

test("a build makes no more than the change needs", () => {
  expect(needs(["samples/catch/catch.blood"])).toEqual(["catch"]);
  expect(needs(["samples/catch/catch.blood", "shell/draw.blood", "shell/shell.blood"])).toEqual(["catch", "shell"]);
});

test("a change in a shared package builds everything", () => {
  expect(needs(["samples/catch/catch.blood", "pkg/pixels/pixels.blood"])).toEqual([]);
});
