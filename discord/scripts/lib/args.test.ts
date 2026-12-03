import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildQuery,
  parseChoice,
  parseEmoji,
  parseIntInRange,
  parseIsoDateTime,
  parseSnowflake,
} from "./args.ts";

test("parseSnowflake: 数字のみ通す", () => {
  assert.equal(
    parseSnowflake("channel", "1546865656253779988"),
    "1546865656253779988",
  );
});

test("parseSnowflake: パス区切りや空・未指定は拒否 (URL を組み替えさせない)", () => {
  assert.throws(() => parseSnowflake("channel", "1/../2"), /--channel/);
  assert.throws(() => parseSnowflake("channel", ""), /--channel/);
  assert.throws(() => parseSnowflake("channel", undefined), /--channel/);
});

test("parseIntInRange: 範囲内の整数を返し、未指定は undefined", () => {
  assert.equal(parseIntInRange("limit", "50", 1, 100), 50);
  assert.equal(parseIntInRange("limit", undefined, 1, 100), undefined);
});

test("parseIntInRange: 範囲外・非整数はエラー", () => {
  assert.throws(() => parseIntInRange("limit", "0", 1, 100), /1〜100/);
  assert.throws(() => parseIntInRange("limit", "101", 1, 100), /1〜100/);
  assert.throws(() => parseIntInRange("limit", "1.5", 1, 100), /整数/);
  assert.throws(() => parseIntInRange("limit", "abc", 1, 100), /整数/);
});

test("parseChoice: 列挙値を型どおりに返す", () => {
  assert.equal(parseChoice("auto-archive", "1440", [60, 1440] as const), 1440);
  assert.equal(
    parseChoice("type", undefined, ["public", "private"] as const),
    undefined,
  );
  assert.throws(
    () => parseChoice("type", "x", ["public", "private"] as const),
    /public\/private/,
  );
});

test("buildQuery: undefined を除き、全部無ければ undefined", () => {
  assert.equal(buildQuery({ a: undefined }), undefined);
  assert.equal(
    buildQuery({ limit: 5, before: undefined, after: "9" })?.toString(),
    "limit=5&after=9",
  );
});

test("parseEmoji: Unicode 絵文字とカスタム name:id を通す", () => {
  assert.equal(parseEmoji("👍"), "👍");
  assert.equal(
    parseEmoji("partyparrot:123456789012345678"),
    "partyparrot:123456789012345678",
  );
});

test("parseEmoji: 不正な値は拒否", () => {
  assert.throws(() => parseEmoji(undefined), /必須/);
  assert.throws(() => parseEmoji("a:b"), /name:id/);
  assert.throws(() => parseEmoji("a/b"), /不正/);
});

test("parseIsoDateTime: 実在する日時を通す (うるう日・小数秒・オフセット含む)", () => {
  assert.equal(
    parseIsoDateTime("before", "2024-02-29T00:00:00Z"),
    "2024-02-29T00:00:00Z",
  );
  assert.equal(
    parseIsoDateTime("before", "2026-12-03T23:59:59.123+09:00"),
    "2026-12-03T23:59:59.123+09:00",
  );
  assert.equal(parseIsoDateTime("before", undefined), undefined);
});

test("parseIsoDateTime: 存在しない日付・範囲外の時刻を拒否する", () => {
  for (const v of [
    "2026-02-30T00:00:00Z",
    "2026-02-29T00:00:00Z",
    "2026-13-01T00:00:00Z",
    "2026-00-10T00:00:00Z",
    "2026-04-31T00:00:00Z",
    "2026-01-01T24:00:00Z",
    "2026-01-01T00:60:00Z",
    "2026-01-01T00:00:60Z",
    "2026-01-01T00:00:00+24:00",
    "2026-01-01",
  ]) {
    assert.throws(() => parseIsoDateTime("before", v), /--before/, v);
  }
});
