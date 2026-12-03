import { DiscordAPIError, HTTPError } from "@discordjs/rest";

/**
 * 応答の出力文字列を作る。Discord の body をそのまま JSON (インデント 2) にする。
 * 204 等 body の無い応答 (`@discordjs/rest` は空の ArrayBuffer を返す) は undefined (何も出力しない)。
 */
export function formatResult(result: unknown): string | undefined {
  if (
    result === undefined ||
    result === null ||
    result instanceof ArrayBuffer ||
    ArrayBuffer.isView(result)
  ) {
    return undefined;
  }
  return JSON.stringify(result, null, 2);
}

/**
 * エラーの出力文字列を作る (stderr 用)。
 * Discord 由来 (`DiscordAPIError` / `HTTPError`) は `{status, code, message, method, url}` の JSON。
 * それ以外は message のみ。リクエストヘッダは含めない。`secret` が文面に紛れ込んでいたら伏せる。
 */
export function formatError(e: unknown, secret?: string): string {
  let text: string;
  if (e instanceof DiscordAPIError) {
    text = JSON.stringify({
      status: e.status,
      code: e.code,
      message: e.message,
      method: e.method,
      url: e.url,
    });
  } else if (e instanceof HTTPError) {
    text = JSON.stringify({
      status: e.status,
      message: e.message,
      method: e.method,
      url: e.url,
    });
  } else {
    text = e instanceof Error ? e.message : String(e);
  }
  if (secret !== undefined && secret !== "") {
    text = text.split(secret).join("***");
  }
  return text;
}
