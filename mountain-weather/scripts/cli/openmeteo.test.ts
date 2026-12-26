import { expect, test } from "bun:test";
import {
  buildForecastUrl,
  HOURLY_VARS,
  type OpenMeteoResponse,
  toResult,
} from "./openmeteo.ts";

const PARAMS = { lat: 35.3606, lon: 138.7274, elevation: 3776, days: 3 };

/** 正常系レスポンスの雛形。時刻 2 点、欠測 (null) を 1 つ含む。 */
function validBody(): OpenMeteoResponse {
  const hourly: Record<string, unknown> = {
    time: ["2026-07-06T00:00", "2026-07-06T01:00"],
  };
  for (const name of HOURLY_VARS) {
    hourly[name] = [1, 2];
  }
  hourly.precipitation_probability = [null, 40]; // 欠測はそのまま残る
  const hourly_units: Record<string, string> = { time: "iso8601" };
  for (const name of HOURLY_VARS) {
    hourly_units[name] = "unit";
  }
  return {
    latitude: 35.375,
    longitude: 138.75,
    elevation: 3776,
    timezone: "Asia/Tokyo",
    hourly_units,
    hourly,
  };
}

test("buildForecastUrl: 固定パラメータと指定値が全て入る", () => {
  const url = new URL(buildForecastUrl(PARAMS));
  const q = url.searchParams;
  expect(q.get("latitude")).toStrictEqual("35.3606");
  expect(q.get("longitude")).toStrictEqual("138.7274");
  expect(q.get("elevation")).toStrictEqual("3776");
  expect(q.get("hourly")).toStrictEqual(HOURLY_VARS.join(","));
  expect(q.get("timezone")).toStrictEqual("Asia/Tokyo");
  expect(q.get("wind_speed_unit")).toStrictEqual("ms");
  expect(q.get("forecast_days")).toStrictEqual("3");
});

test("toResult: 時刻ごとのレコードに整形し、単位と null を保持する", () => {
  const r = toResult(validBody(), PARAMS);
  expect(r.elevation).toStrictEqual(3776);
  expect(r.hourly.length).toStrictEqual(2);
  expect(r.hourly[0].time).toStrictEqual("2026-07-06T00:00");
  expect(r.hourly[0].temperature_2m).toStrictEqual(1);
  expect(r.hourly[0].precipitation_probability).toStrictEqual(null);
  expect(r.hourly[1].precipitation_probability).toStrictEqual(40);
  expect(r.units.temperature_2m).toStrictEqual("unit");
  expect(r.license).toStrictEqual("CC BY 4.0");
});

test("toResult: elevation 不一致は例外 (標高補正の検証)", () => {
  const body = validBody();
  body.elevation = 3720; // API が DEM 標高等に置き換えた想定
  expect(() => toResult(body, PARAMS)).toThrow(/elevation/);
});

test("toResult: error レスポンスは reason 付きで例外", () => {
  const body: OpenMeteoResponse = { error: true, reason: "Invalid latitude" };
  expect(() => toResult(body, PARAMS)).toThrow(/Invalid latitude/);
});

test("toResult: 変数の欠落は例外 (API 構造変化)", () => {
  const body = validBody();
  delete (body.hourly as Record<string, unknown>).freezing_level_height;
  expect(() => toResult(body, PARAMS)).toThrow(/freezing_level_height/);
});

test("toResult: 時刻列と長さ不一致は例外", () => {
  const body = validBody();
  (body.hourly as Record<string, unknown>).temperature_2m = [1];
  expect(() => toResult(body, PARAMS)).toThrow(/temperature_2m/);
});
