import { test } from "node:test";
import assert from "node:assert/strict";
import { includesLoose, normalizeForSearch } from "./normalize.ts";

const VARIANTS = ["ヶ", "ケ", "ｹ", "ヵ", "ゕ", "ゖ", "が", "ガ"];

test("normalizeForSearch: 寄せる文字はすべて同じ文字になる", () => {
  const expected = normalizeForSearch("ケ");
  for (const v of VARIANTS) {
    assert.equal(normalizeForSearch(v), expected, v);
  }
});

test("normalizeForSearch: それ以外の文字は変わらない", () => {
  for (const s of ["か", "カ", "け", "ゲ", "岳", "ＡＢＣ１２３", "駒"]) {
    assert.equal(normalizeForSearch(s), s, s);
  }
});

test("includesLoose: 表記ゆれを両方向で同一視する", () => {
  assert.ok(includesLoose("駒ヶ岳", "駒ヵ岳"));
  assert.ok(includesLoose("駒ヵ岳", "駒ヶ岳"));
  assert.ok(includesLoose("駒ガ岳", "駒ケ"));
  assert.ok(includesLoose("駒ケ", "駒ゖ"));
});

test("includesLoose: 別の文字は一致しない", () => {
  assert.equal(includesLoose("駒ヶ岳", "駒か岳"), false);
  assert.equal(includesLoose("駒ヶ岳", "駒ゲ岳"), false);
});
