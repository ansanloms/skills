import { expect, test } from "bun:test";
import { buildBatchDeleteBody } from "./batch-delete.ts";

test("buildBatchDeleteBody: names 配列をそのまま { names } に包む", () => {
  expect(buildBatchDeleteBody(["a", "b"])).toStrictEqual({ names: ["a", "b"] });
});

test("buildBatchDeleteBody: 空配列も許容する", () => {
  expect(buildBatchDeleteBody([])).toStrictEqual({ names: [] });
});
