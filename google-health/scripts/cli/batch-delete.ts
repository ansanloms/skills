#!/usr/bin/env bun
// Google Health API の dataPoints:batchDelete で複数件をまとめて削除する (応答は Operation。response.dataPoints に削除した DataPoint)
import { exitUsage, parseCliArgs } from "../lib/args.ts";
import { loadTokenConfig } from "../lib/config.ts";
import { getValidToken } from "../lib/token-file.ts";
import { buildBatchDeleteBody } from "../lib/batch-delete.ts";
import { printOperation } from "../lib/body.ts";
import { dataPointsUrl, request } from "../lib/api.ts";

const USAGE = "usage: batch-delete <dataType> <dataPoint name...>";

const { positionals } = parseCliArgs({}, USAGE, true);

const dataType = positionals[0];
const names = positionals.slice(1);
if (dataType === undefined || names.length === 0) {
  exitUsage(USAGE);
}

try {
  const config = await loadTokenConfig();
  const token = await getValidToken(config);
  const url = dataPointsUrl(dataType, "batchDelete");
  const text = await request(
    url,
    token.access_token,
    "POST",
    buildBatchDeleteBody(names),
  );

  printOperation(text);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
