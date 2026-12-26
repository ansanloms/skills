#!/usr/bin/env bun
// Google Health API の認可 URL を組み立てて出力する (auth コマンドが使えない場合の退路。ブラウザで開いて認可コードを取得し、token コマンドへ渡す)
import { exitUsage, parseCliArgs } from "../lib/args.ts";
import { DEFAULT_PORT, loadAuthUrlConfig } from "../lib/config.ts";
import { parsePort } from "../lib/port.ts";
import { buildAuthUrl, DEFAULT_SCOPES, generateState } from "../lib/oauth.ts";

const USAGE = "usage: auth-url [--port <port>] [--scope <scope>...]";

const { values } = parseCliArgs(
  {
    // redirect_uri (http://localhost:<port>) に使う port (既定は DEFAULT_PORT)。auth コマンドの --port・token コマンドの --port と揃える
    port: { type: "string", short: "p", default: String(DEFAULT_PORT) },
    // 取得スコープ (繰り返し指定可。省略時は activity_and_fitness・health_metrics_and_measurements・sleep・nutrition の readonly/writeonly 計 8 種)
    scope: { type: "string", short: "s", multiple: true },
  },
  USAGE,
);

const { scope } = values;
const port = parsePort(values.port ?? String(DEFAULT_PORT));
if (port === undefined) {
  exitUsage(USAGE, `--port は 1〜65535 の整数で指定する: ${values.port}`);
}

try {
  const config = await loadAuthUrlConfig(port);
  const state = generateState();
  console.log(
    buildAuthUrl({
      clientId: config.clientId,
      redirectUri: config.redirectUri,
      scopes: scope !== undefined && scope.length > 0 ? scope : DEFAULT_SCOPES,
      state,
    }),
  );
  console.error(`state: ${state}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
