import { REST, type RequestData } from "@discordjs/rest";

/**
 * Discord REST クライアントの最小インタフェース。
 * `@discordjs/rest` の `REST` がこの形を満たす。単体テストでは fake を注入してネットワークに出さない。
 */
export type RestLike = {
  get(route: `/${string}`, options?: RequestData): Promise<unknown>;
  post(route: `/${string}`, options?: RequestData): Promise<unknown>;
  put(route: `/${string}`, options?: RequestData): Promise<unknown>;
  patch(route: `/${string}`, options?: RequestData): Promise<unknown>;
  delete(route: `/${string}`, options?: RequestData): Promise<unknown>;
};

/** 必須環境変数を読む。無ければ変数名を含むエラーを投げる (値はエラーに含めない)。 */
export function requireEnv(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const value = env[name];
  if (value === undefined || value === "") {
    throw new Error(`環境変数 ${name} が未設定`);
  }
  return value;
}

/** 添付付き送信のタイムアウト (ms)。既定の 15000 ではアップロードが間に合わないことがある。 */
export const UPLOAD_TIMEOUT_MS = 120000;

/**
 * メソッドごとの `REST` オプション。
 * GET は冪等なので既定の再試行 (3 回) に任せる。書き込み (POST/PATCH/PUT/DELETE) は
 * タイムアウトや 5xx の自動再送でメッセージが重複しうるため、再試行しない (retries 0)。
 */
export function restOptionsFor(
  method: "read" | "write",
  opts: { writeTimeout?: number } = {},
): { version: "10"; retries?: number; timeout?: number } {
  if (method === "read") {
    return { version: "10" };
  }
  return {
    version: "10",
    retries: 0,
    ...(opts.writeTimeout !== undefined ? { timeout: opts.writeTimeout } : {}),
  };
}

/**
 * `DISCORD_BOT_TOKEN` から REST クライアントを作る。
 * 429 の待機・バケットの事前待ちは全メソッドで `REST` が行う。5xx・タイムアウトの再試行は GET のみ。
 */
export function createRest(
  env: NodeJS.ProcessEnv = process.env,
  opts: { writeTimeout?: number } = {},
): RestLike {
  const token = requireEnv("DISCORD_BOT_TOKEN", env);
  const reader = new REST(restOptionsFor("read", opts)).setToken(token);
  const writer = new REST(restOptionsFor("write", opts)).setToken(token);
  return {
    get: (route, options) => reader.get(route, options),
    post: (route, options) => writer.post(route, options),
    put: (route, options) => writer.put(route, options),
    patch: (route, options) => writer.patch(route, options),
    delete: (route, options) => writer.delete(route, options),
  };
}
