import { expect, test } from "bun:test";
import { normalizeWindowSize } from "./duration.ts";

test("normalizeWindowSize: 秒はそのまま", () => {
  expect(normalizeWindowSize("30s")).toStrictEqual("30s");
});

test("normalizeWindowSize: 分は秒に換算する", () => {
  expect(normalizeWindowSize("5m")).toStrictEqual("300s");
});

test("normalizeWindowSize: 時間は秒に換算する", () => {
  expect(normalizeWindowSize("1h")).toStrictEqual("3600s");
});

test("normalizeWindowSize: 単位が無い・未対応の単位はエラー", () => {
  expect(() => normalizeWindowSize("5")).toThrow(/--window/);
  expect(() => normalizeWindowSize("5min")).toThrow(/--window/);
  expect(() => normalizeWindowSize("5d")).toThrow(/--window/);
});

test("normalizeWindowSize: 0 秒はどの単位でも拒否する", () => {
  expect(() => normalizeWindowSize("0s")).toThrow(/0 秒/);
  expect(() => normalizeWindowSize("0m")).toThrow(/0 秒/);
  expect(() => normalizeWindowSize("0h")).toThrow(/0 秒/);
});
