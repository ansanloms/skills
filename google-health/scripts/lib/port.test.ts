import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePort } from "./port.ts";

test("parsePort: 1〜65535 の整数を通す", () => {
  assert.equal(parsePort("8080"), 8080);
  assert.equal(parsePort("1"), 1);
  assert.equal(parsePort("65535"), 65535);
});

test("parsePort: 不正な値を弾く", () => {
  for (const v of ["8080abc", "", "0", "65536", "1.5", "-1", "abc"]) {
    assert.equal(parsePort(v), undefined, v);
  }
});
