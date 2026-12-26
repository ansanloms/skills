#!/usr/bin/env bun
// Google Health API の dataPoints:rollUp を取得し、全ページ結合した JSON を出力する
import { parseCliArgs } from "../lib/args.ts";
import { loadTokenConfig } from "../lib/config.ts";
import { getValidToken } from "../lib/token-file.ts";
import { normalizeWindowSize } from "../lib/duration.ts";
import { validateRfc3339Range } from "../lib/filter.ts";
import { API_BASE, postPaginated } from "../lib/api.ts";

const USAGE =
  "usage: rollup <dataType> --from=<RFC3339> --to=<RFC3339> --window=<30s|5m|1h>";

const { values, positionals } = parseCliArgs(
  {
    // 取得範囲の開始 (RFC3339)
    from: { type: "string" },
    // 取得範囲の終了 (RFC3339)
    to: { type: "string" },
    // 集計単位 (30s / 5m / 1h のように <数値>s|m|h で指定する。API へは秒に正規化した <秒>s で送る)
    window: { type: "string" },
  },
  USAGE,
  true,
);

const dataType = positionals[0];
const { from, to, window } = values;
if (dataType === undefined) {
  console.error(USAGE);
  process.exit(1);
}
if (from === undefined || to === undefined || window === undefined) {
  console.error("usage: --from・--to・--window は必須");
  process.exit(1);
}

try {
  validateRfc3339Range(from, to);
  const windowSize = normalizeWindowSize(window);
  const config = await loadTokenConfig();
  const token = await getValidToken(config);

  const url = `${API_BASE}/users/me/dataTypes/${dataType}/dataPoints:rollUp`;
  const rollupDataPoints = await postPaginated(
    url,
    token.access_token,
    { range: { startTime: from, endTime: to }, windowSize },
    "rollupDataPoints",
  );
  console.log(JSON.stringify({ rollupDataPoints }));
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
