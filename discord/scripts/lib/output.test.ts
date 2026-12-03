import { test } from "node:test";
import assert from "node:assert/strict";
import { DiscordAPIError, HTTPError } from "@discordjs/rest";
import { formatError, formatResult } from "./output.ts";

test("formatResult: オブジェクトをインデント 2 の JSON にする", () => {
  assert.equal(formatResult({ id: "1" }), '{\n  "id": "1"\n}');
});

test("formatResult: 配列も JSON", () => {
  assert.equal(formatResult([{ id: "1" }]), '[\n  {\n    "id": "1"\n  }\n]');
});

test("formatResult: 204 の空 body (ArrayBuffer)・undefined・null は出力なし", () => {
  assert.equal(formatResult(new ArrayBuffer(0)), undefined);
  assert.equal(formatResult(undefined), undefined);
  assert.equal(formatResult(null), undefined);
});

test("formatResult: snowflake の文字列は桁落ちせずそのまま出る", () => {
  const out = formatResult({ id: "1546865656253779988" });
  assert.match(out!, /"1546865656253779988"/);
});

test("formatError: DiscordAPIError は {status, code, message, method, url} の JSON", () => {
  const e = new DiscordAPIError(
    { message: "401: Unauthorized", code: 0 },
    0,
    401,
    "GET",
    "https://discord.com/api/v10/users/%40me",
    {},
  );
  assert.deepEqual(JSON.parse(formatError(e)), {
    status: 401,
    code: 0,
    message: "401: Unauthorized",
    method: "GET",
    url: "https://discord.com/api/v10/users/%40me",
  });
});

test("formatError: HTTPError は status・message・method・url の JSON", () => {
  const e = new HTTPError(
    503,
    "Service Unavailable",
    "GET",
    "https://discord.com/api/v10/x",
    {},
  );
  assert.deepEqual(JSON.parse(formatError(e)), {
    status: 503,
    message: "Service Unavailable",
    method: "GET",
    url: "https://discord.com/api/v10/x",
  });
});

test("formatError: 通常のエラーは message のみ", () => {
  assert.equal(
    formatError(new Error("環境変数 DISCORD_BOT_TOKEN が未設定")),
    "環境変数 DISCORD_BOT_TOKEN が未設定",
  );
});

test("formatError: トークンが文面に紛れても伏せる", () => {
  assert.equal(
    formatError(new Error("bad tok-123 here"), "tok-123"),
    "bad *** here",
  );
});

test("formatError: リクエストヘッダ (Authorization) を含まない", () => {
  const e = new DiscordAPIError(
    { message: "m", code: 1 },
    1,
    400,
    "POST",
    "https://x/y",
    {
      body: { a: 1 },
    },
  );
  assert.doesNotMatch(formatError(e), /Authorization|Bot /i);
});
