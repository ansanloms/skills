#!/usr/bin/env bun
// Google Health API の dataPoints (POST .../dataTypes/<type>/dataPoints) へ 1 件登録し、応答 (Operation) をそのまま標準出力へ出す
import { exitUsage, parseCliArgs } from "../lib/args.ts";
import { loadTokenConfig } from "../lib/config.ts";
import { getValidToken } from "../lib/token-file.ts";
import { parseBodyArg, printOperation, readBodyArg } from "../lib/body.ts";
import { dataPointsUrl, request } from "../lib/api.ts";

const USAGE = "usage: create <dataType> --body='<JSON>' (または --body=-)";

const { values, positionals } = parseCliArgs(
  {
    // 登録する DataPoint の JSON (文字列)。'-' を指定すると標準入力から読む
    body: { type: "string" },
  },
  USAGE,
  true,
);

const dataType = positionals[0];
const { body } = values;
if (dataType === undefined) {
  exitUsage(USAGE);
}
if (body === undefined) {
  console.error("usage: --body は必須 ('-' で標準入力から読む)");
  process.exit(1);
}

try {
  const parsed = parseBodyArg(await readBodyArg(body));

  const config = await loadTokenConfig();
  const token = await getValidToken(config);
  const url = dataPointsUrl(dataType);
  const text = await request(url, token.access_token, "POST", parsed);

  printOperation(text);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
