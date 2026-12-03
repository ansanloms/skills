import { test } from "node:test";
import assert from "node:assert/strict";
import { restOptionsFor, UPLOAD_TIMEOUT_MS } from "./client.ts";

test("restOptionsFor: GET は既定の再試行・タイムアウトに任せる", () => {
  assert.deepEqual(restOptionsFor("read"), { version: "10" });
  assert.deepEqual(restOptionsFor("read", { writeTimeout: 1 }), {
    version: "10",
  });
});

test("restOptionsFor: 書き込みは retries 0。タイムアウトは指定時のみ上書き", () => {
  assert.deepEqual(restOptionsFor("write"), { version: "10", retries: 0 });
  assert.deepEqual(
    restOptionsFor("write", { writeTimeout: UPLOAD_TIMEOUT_MS }),
    {
      version: "10",
      retries: 0,
      timeout: 120000,
    },
  );
});
