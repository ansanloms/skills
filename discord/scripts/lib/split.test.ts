import { test } from "node:test";
import assert from "node:assert/strict";
import { countCodePoints, splitContent } from "./split.ts";

test("splitContent: 空文字は空配列", () => {
  assert.deepEqual(splitContent(""), []);
});

test("splitContent: 上限以下は 1 チャンク", () => {
  assert.deepEqual(splitContent("a".repeat(2000)), ["a".repeat(2000)]);
});

test("splitContent: 2001 文字は 2000 + 1 に分かれる", () => {
  const chunks = splitContent("a".repeat(2001));
  assert.deepEqual(
    chunks.map((c) => c.length),
    [2000, 1],
  );
});

test("splitContent: 4000 文字ちょうどは 2 チャンク", () => {
  assert.equal(splitContent("a".repeat(4000)).length, 2);
});

test("splitContent: コードポイント数で数える (サロゲートペアの絵文字は 1 文字)", () => {
  const text = "😀".repeat(2000);
  assert.equal(text.length, 4000);
  assert.deepEqual(splitContent(text), [text]);
  const chunks = splitContent("😀".repeat(2001));
  assert.deepEqual(
    chunks.map((c) => countCodePoints(c)),
    [2000, 1],
  );
});

test("splitContent: 絵文字の途中 (サロゲートの間) では切れず、結合すると元に戻る", () => {
  const text = "a" + "😀".repeat(2500);
  const chunks = splitContent(text, 2000);
  for (const c of chunks) {
    assert.equal(c.isWellFormed(), true);
  }
  assert.equal(chunks.join(""), text);
});

test("splitContent: limit を指定できる", () => {
  assert.deepEqual(splitContent("abcde", 2), ["ab", "cd", "e"]);
});

test("countCodePoints: 絵文字は 1 と数える", () => {
  assert.equal(countCodePoints("a😀"), 2);
});
