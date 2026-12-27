import { expect, test } from "bun:test";
import { errorReason } from "./error.ts";

test.each([
  [Object.assign(new Error("長いメッセージ"), { code: "EACCES" }), "EACCES"],
  [new Error("1 行目\n2 行目"), "1 行目"],
  [Object.assign(new Error("数値の code"), { code: 1 }), "数値の code"],
  ["文字列の例外", "文字列の例外"],
  [null, "null"],
])("errorReason: %p は %s", (e, reason) => {
  expect(errorReason(e)).toBe(reason);
});
