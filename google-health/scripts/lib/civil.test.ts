import { expect, test } from "bun:test";
import {
  buildDailyRollupRange,
  checkDailyRollupRangeLimit,
  nextCivilDate,
  parseCivilDate,
} from "./civil.ts";

test("parseCivilDate: YYYY-MM-DD を分解する", () => {
  expect(parseCivilDate("2026-03-03")).toStrictEqual({
    year: 2026,
    month: 3,
    day: 3,
  });
});

test("parseCivilDate: 不正形式はエラー", () => {
  expect(() => parseCivilDate("2026/03/03")).toThrow(/YYYY-MM-DD/);
});

test("parseCivilDate: 存在しない日付 (2026-02-31) はエラー", () => {
  expect(() => parseCivilDate("2026-02-31")).toThrow(/存在しない/);
});

test("parseCivilDate: 存在しない日付 (2026-04-31、4 月は 30 日まで) はエラー", () => {
  expect(() => parseCivilDate("2026-04-31")).toThrow(/存在しない/);
});

test("nextCivilDate: 月末をまたぐ", () => {
  expect(nextCivilDate({ year: 2026, month: 1, day: 31 })).toStrictEqual({
    year: 2026,
    month: 2,
    day: 1,
  });
});

test("nextCivilDate: 年末をまたぐ", () => {
  expect(nextCivilDate({ year: 2026, month: 12, day: 31 })).toStrictEqual({
    year: 2027,
    month: 1,
    day: 1,
  });
});

test("buildDailyRollupRange: --to は inclusive として翌日 00:00:00 を end にする", () => {
  const range = buildDailyRollupRange("2026-03-03", "2026-03-05");
  expect(range).toStrictEqual({
    start: {
      date: { year: 2026, month: 3, day: 3 },
      time: { hours: 0, minutes: 0, seconds: 0, nanos: 0 },
    },
    end: {
      date: { year: 2026, month: 3, day: 6 },
      time: { hours: 0, minutes: 0, seconds: 0, nanos: 0 },
    },
  });
});

test("checkDailyRollupRangeLimit: 対象 dataType で 14 日ちょうどは OK (境界)", () => {
  const range = buildDailyRollupRange("2026-01-01", "2026-01-14");
  checkDailyRollupRangeLimit("total-calories", range);
});

test("checkDailyRollupRangeLimit: 対象 dataType で 15 日は NG (境界)", () => {
  const range = buildDailyRollupRange("2026-01-01", "2026-01-15");
  expect(() => checkDailyRollupRangeLimit("total-calories", range)).toThrow(
    /14/,
  );
});

test("checkDailyRollupRangeLimit: 対象外の dataType は日数に関係なく通す", () => {
  const range = buildDailyRollupRange("2026-01-01", "2026-02-01");
  checkDailyRollupRangeLimit("steps", range);
});

test("buildDailyRollupRange: from == to は許容する (inclusive の境界)", () => {
  const range = buildDailyRollupRange("2026-03-03", "2026-03-03");
  expect(range.start.date).toStrictEqual({ year: 2026, month: 3, day: 3 });
  expect(range.end.date).toStrictEqual({ year: 2026, month: 3, day: 4 });
});

test("buildDailyRollupRange: from が to より後だとエラー (どちらが逆かを書く)", () => {
  expect(() => buildDailyRollupRange("2026-03-05", "2026-03-03")).toThrow(
    /from=2026-03-05/,
  );
});
