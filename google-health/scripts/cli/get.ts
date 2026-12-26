#!/usr/bin/env bun
// Google Health API の dataPoint 1 件 (GET <name>) を取得し、応答をそのまま標準出力へ出す
import { parseCliArgs } from "../lib/args.ts";
import { loadTokenConfig } from "../lib/config.ts";
import { getValidToken } from "../lib/token-file.ts";
import { API_BASE, request } from "../lib/api.ts";

const USAGE =
  "usage: get <dataPoint name> (例: users/me/dataTypes/steps/dataPoints/<id>)";

const { positionals } = parseCliArgs({}, USAGE, true);

const name = positionals[0];
if (name === undefined) {
  console.error(USAGE);
  process.exit(1);
}

try {
  const config = await loadTokenConfig();
  const token = await getValidToken(config);
  const url = `${API_BASE}/${name}`;
  const text = await request(url, token.access_token, "GET", undefined);
  console.log(text);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
