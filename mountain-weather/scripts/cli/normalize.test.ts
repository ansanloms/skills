import { expect, test } from "bun:test";
import { includesLoose, normalizeForSearch } from "./normalize.ts";

const VARIANTS = ["ヶ", "ケ", "ｹ", "ヵ", "ゕ", "ゖ", "が", "ガ"];

test("normalizeForSearch: 寄せる文字はすべて同じ文字になる", () => {
  const expected = normalizeForSearch("ケ");
  for (const v of VARIANTS) {
    expect(normalizeForSearch(v), v).toBe(expected);
  }
});

test("normalizeForSearch: それ以外の文字は変わらない", () => {
  for (const s of ["か", "カ", "け", "ゲ", "岳", "ＡＢＣ１２３", "駒"]) {
    expect(normalizeForSearch(s), s).toBe(s);
  }
});

test("includesLoose: 表記ゆれを両方向で同一視する", () => {
  expect(includesLoose("駒ヶ岳", "駒ヵ岳")).toBe(true);
  expect(includesLoose("駒ヵ岳", "駒ヶ岳")).toBe(true);
  expect(includesLoose("駒ガ岳", "駒ケ")).toBe(true);
  expect(includesLoose("駒ケ", "駒ゖ")).toBe(true);
});

test("includesLoose: 別の文字は一致しない", () => {
  expect(includesLoose("駒ヶ岳", "駒か岳")).toBe(false);
  expect(includesLoose("駒ヶ岳", "駒ゲ岳")).toBe(false);
});
