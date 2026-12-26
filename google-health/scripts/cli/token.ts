#!/usr/bin/env bun
// 認可コードをアクセストークン・リフレッシュトークンに交換し、トークンファイルへ保存する (認可から数分以内に実行する。auth-url と組み合わせて使う退路)
import { exitUsage, parseCliArgs } from "../lib/args.ts";
import { parsePort } from "../lib/port.ts";
import { DEFAULT_PORT, loadTokenConfig } from "../lib/config.ts";
import { exchangeCode } from "../lib/oauth.ts";
import {
  assertTokenPathWritable,
  toStoredToken,
  writeTokenFile,
} from "../lib/token-file.ts";

const USAGE = "usage: token <code> [--port <port>]";

const { values, positionals } = parseCliArgs(
  {
    // redirect_uri (http://localhost:<port>) に使う port (既定は DEFAULT_PORT)。auth-url 実行時と同じ値を指定する
    port: { type: "string", short: "p", default: String(DEFAULT_PORT) },
  },
  USAGE,
  true,
);

const port = parsePort(values.port ?? String(DEFAULT_PORT));
if (port === undefined) {
  exitUsage(USAGE, `--port は 1〜65535 の整数で指定する: ${values.port}`);
}

const code = positionals[0];
if (code === undefined) {
  console.error(USAGE);
  process.exit(1);
}

try {
  const config = await loadTokenConfig(port);
  await assertTokenPathWritable(config.tokenPath);
  const resp = await exchangeCode({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    redirectUri: config.redirectUri,
    code,
  });
  const stored = toStoredToken(resp, new Date());
  await writeTokenFile(config.tokenPath, stored);
  console.log(
    JSON.stringify(
      {
        token_path: config.tokenPath,
        expires_in: stored.expires_in,
        obtained_at: stored.obtained_at,
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
