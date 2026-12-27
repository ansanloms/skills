/**
 * Google Health API の設定を読み込む。
 * OAuth client (client_id・client_secret) は `auth-setup` で取り込んだ client ファイルから読む。
 * トークンファイルの場所は環境変数 GOOGLE_HEALTH_TOKEN_PATH で上書きでき、未設定なら client ファイルと同じディレクトリ。
 * 用途 (auth-url / token・datapoints・daily-rollup) ごとに必須項目が違うため、関数を分けてある。
 * redirect_uri は設定にせず、localhost リスナー (`auth` コマンド) の port から組み立てる
 * (`http://localhost:<port>`)。port は呼び出し側 (CLI の `--port`) から渡し、省略時は DEFAULT_PORT を使う。
 */
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { readClientFile } from "./client-file.ts";

/** redirect_uri・`auth` コマンドの既定 listen port。 */
export const DEFAULT_PORT = 8765;

/** port から redirect_uri を組み立てる。 */
export function redirectUriForPort(port: number): string {
  return `http://localhost:${port}`;
}

/** 秘密のファイルの置き場所を決める値が絶対パスでなければ例外。相対パスは `--cwd` の起動で scripts の中を指す。 */
function assertAbsolute(name: string, value: string): void {
  if (!isAbsolute(value)) {
    throw new Error(
      `${name} は絶対パスで設定する (相対パスは scripts ディレクトリ基準で解決されるため): ${value}`,
    );
  }
}

/**
 * client ファイル・トークンファイルを置くディレクトリ。
 * XDG_CONFIG_HOME が絶対パスならその下、それ以外 (未設定・空・相対パス) は `~/.config` の下の google-health。
 * HOME 由来の結果が相対パス、または GOOGLE_HEALTH_TOKEN_PATH が相対パスなら例外。
 */
export function configDir(): string {
  // 全コマンドがここを通る。client の取り込みより前に止めるため、トークンの置き場所もここで検査する。
  const tokenPath = process.env["GOOGLE_HEALTH_TOKEN_PATH"];
  if (tokenPath !== undefined && tokenPath !== "") {
    assertAbsolute("GOOGLE_HEALTH_TOKEN_PATH", tokenPath);
  }
  const xdg = process.env["XDG_CONFIG_HOME"];
  if (xdg !== undefined && isAbsolute(xdg)) {
    return join(xdg, "google-health");
  }
  const home = homedir();
  assertAbsolute("HOME", home);
  return join(home, ".config", "google-health");
}

/** `auth-setup` が取り込んだ OAuth client ファイルの場所。 */
export function clientPath(): string {
  return join(configDir(), "client_credentials.json");
}

/** トークンファイルの既定の場所。 */
export function defaultTokenPath(): string {
  return join(configDir(), "token.json");
}

/** auth-url コマンド向けの設定。client_secret は不要。 */
export type AuthUrlConfig = {
  clientId: string;
  redirectUri: string;
};

export async function loadAuthUrlConfig(
  port: number = DEFAULT_PORT,
): Promise<AuthUrlConfig> {
  return {
    clientId: (await readClientFile(clientPath())).clientId,
    redirectUri: redirectUriForPort(port),
  };
}

/** token・datapoints・daily-rollup コマンド向けの設定。トークンファイルの読み書きに使う。 */
export type TokenConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  tokenPath: string;
};

export async function loadTokenConfig(
  port: number = DEFAULT_PORT,
): Promise<TokenConfig> {
  const { clientId, clientSecret } = await readClientFile(clientPath());
  const envTokenPath = process.env["GOOGLE_HEALTH_TOKEN_PATH"];
  return {
    clientId,
    clientSecret,
    redirectUri: redirectUriForPort(port),
    tokenPath:
      envTokenPath !== undefined && envTokenPath !== ""
        ? envTokenPath
        : defaultTokenPath(),
  };
}
