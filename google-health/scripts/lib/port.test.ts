import { expect, test } from "bun:test";
import { parsePort } from "./port.ts";

test("parsePort: 1〜65535 の整数を通す", () => {
  expect(parsePort("8080")).toBe(8080);
  expect(parsePort("1")).toBe(1);
  expect(parsePort("65535")).toBe(65535);
});

test("parsePort: 不正な値を弾く", () => {
  for (const v of ["8080abc", "", "0", "65536", "1.5", "-1", "abc"]) {
    expect(parsePort(v), v).toBe(undefined);
  }
});
