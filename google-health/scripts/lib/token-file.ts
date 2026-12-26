/**
 * トークンファイル (access_token・refresh_token・expires_in 等) の読み書きと期限判定・更新。
 */
import { open, rename, unlink } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { TokenConfig } from "./config.ts";
import type { ExchangeCodeResponse, RefreshResponse } from "./oauth.ts";
import { refreshToken as requestRefreshToken } from "./oauth.ts";

/** この package の scripts ディレクトリ (エラー文のコマンド案内用)。 */
const SCRIPTS_DIR = resolve(import.meta.dirname, "..");

export type StoredToken = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
  token_type: string;
  /** トークンを取得・更新した時刻 (RFC3339, UTC)。 */
  obtained_at: string;
};

const REQUIRED_STRING_FIELDS = [
  "access_token",
  "refresh_token",
  "scope",
  "token_type",
  "obtained_at",
] as const;
const REQUIRED_NUMBER_FIELDS = ["expires_in"] as const;

/** トークンファイルを読む。無い・壊れている場合は例外。 */
export async function readTokenFile(path: string): Promise<StoredToken> {
  let text: string;
  try {
    text = await Bun.file(path).text();
  } catch (e) {
    throw new Error(
      `トークンファイル (${path}) が読めない。先に token コマンドで取得する (親ディレクトリ ${dirname(
        path,
      )} が無い場合は事前に作成しておく): ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
  if (text.length === 0) {
    throw new Error(
      `トークンファイル (${path}) が空。未認可の可能性がある。\`bun --config="${SCRIPTS_DIR}/bunfig.toml" --tsconfig-override="${SCRIPTS_DIR}/tsconfig.json" "${SCRIPTS_DIR}/cli/auth.ts"\` を実行する (localhost に届かない端末では auth-url と token <code> の組み合わせ)。`,
    );
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`トークンファイル (${path}) が JSON として解釈できない`);
  }
  const rec =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : undefined;
  const ok =
    rec !== undefined &&
    REQUIRED_STRING_FIELDS.every((k) => typeof rec[k] === "string") &&
    REQUIRED_NUMBER_FIELDS.every((k) => typeof rec[k] === "number");
  if (!ok) {
    throw new Error(
      `トークンファイル (${path}) に必要なフィールドが揃っていない`,
    );
  }
  return rec as unknown as StoredToken;
}

/**
 * トークンファイルの親ディレクトリが存在し書き込めるかを、ネットワークに出る前に検査する。
 * ファイルのパスだけを扱い、親ディレクトリの mkdir はしない。ファイルパス自身への試し書き
 * (open。既存ファイルの内容は変更せず、位置を進めずに閉じる) で判定する。
 * ファイルが元から存在しなかった場合は排他作成 (`wx`) で存在確認と作成を兼ねて
 * probe し、probe 後に unlink で削除して空ファイルを残さない (既存ファイルがある場合は上書き可否だけを見る)。
 */
export async function assertTokenPathWritable(path: string): Promise<void> {
  let file: FileHandle;
  let created: boolean;
  try {
    try {
      file = await open(path, "wx", 0o600);
      created = true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") {
        throw e;
      }
      // 書き込み専用・切り詰め無し。ディレクトリなら EISDIR で止まる。
      file = await open(path, "a");
      created = false;
    }
  } catch (e) {
    const dir = dirname(path);
    throw new Error(
      `トークンファイル (${path}) の親ディレクトリ (${dir}) が無いか書き込めない。先に mkdir -p -m 700 ${dir} で作成しておく: ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
  await file.close();
  if (created) {
    await unlink(path);
  }
}

/**
 * トークンファイルを書く (パーミッション 0o600)。
 * 親ディレクトリは事前に存在している必要がある (作成はしない。ファイルのパスだけを扱う)。
 * 並列実行中の読み取りが truncate 中の内容を掴んだり、書き込み中断で refresh_token を失ったりしないよう、
 * `<path>.tmp` へ書いてから rename で置き換える (rename は同一ファイルシステム内ではアトミック)。
 * `.tmp` は 排他作成 (`wx`。O_EXCL 相当)する。datapoints と daily-rollup が同時に refresh すると
 * どちらも同じ `.tmp` へ書こうとし得るため、先着以外は EEXIST になり、先着の rename でパスが空くのを
 * 待って再試行する (intervalMs 間隔、最大 retries 回)。再試行しても空かない場合は他プロセスが書き込み中の
 * 可能性があるとして例外を投げる (他プロセスの `.tmp` を無断で削除はしない)。
 */
export async function writeTokenFile(
  path: string,
  token: StoredToken,
  retry: { retries?: number; intervalMs?: number } = {},
): Promise<void> {
  const { retries = 40, intervalMs = 50 } = retry;
  const tmpPath = `${path}.tmp`;
  let file: FileHandle;
  for (let attempt = 0; ; attempt++) {
    try {
      file = await open(tmpPath, "wx", 0o600);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") {
        if (attempt >= retries) {
          throw new Error(
            `${tmpPath} が残っている。他のプロセスが書き込み中でなければ削除して再実行する。`,
            { cause: e },
          );
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
        continue;
      }
      throw new Error(
        `トークンファイル (${path}) が書けない。親ディレクトリ (${dirname(
          path,
        )}) が無い場合は事前に作成しておく: ${
          e instanceof Error ? e.message : String(e)
        }`,
        { cause: e },
      );
    }
  }
  try {
    await file.writeFile(JSON.stringify(token, null, 2) + "\n");
    await file.close();
    await rename(tmpPath, path);
  } catch (e) {
    // 上の writeFile/close が成功済みなら二重 close になるだけなので無視する。
    await file.close().catch(() => {});
    await unlink(tmpPath).catch(() => {});
    throw new Error(
      `トークンファイル (${path}) が書けない。親ディレクトリ (${dirname(
        path,
      )}) が無い場合は事前に作成しておく: ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
}

/**
 * obtained_at + expires_in (秒) - marginSeconds を過ぎていれば期限切れ (refresh 要) とみなす。
 * obtained_at が日時として解釈できない、または expires_in が有限数でない場合も期限切れとみなす。
 */
export function isExpired(
  token: StoredToken,
  now: Date = new Date(),
  marginSeconds = 60,
): boolean {
  const obtainedAt = new Date(token.obtained_at).getTime();
  if (!Number.isFinite(obtainedAt) || !Number.isFinite(token.expires_in)) {
    return true;
  }
  const expiresAt = obtainedAt + token.expires_in * 1000 - marginSeconds * 1000;
  return now.getTime() >= expiresAt;
}

/** /token (authorization_code) のレスポンスから StoredToken を組み立てる。 */
export function toStoredToken(
  resp: ExchangeCodeResponse,
  now: Date,
): StoredToken {
  return {
    access_token: resp.access_token,
    expires_in: resp.expires_in,
    refresh_token: resp.refresh_token,
    scope: resp.scope,
    token_type: resp.token_type,
    obtained_at: now.toISOString(),
  };
}

/**
 * refresh 成功時に StoredToken を更新する。access_token・expires_in・obtained_at は必ず更新する。
 * refresh_token はレスポンスに含まれていればそれで差し替え (無ければ前回の値を維持)、
 * scope・token_type は前回の値を維持する。StoredToken のフィールドだけを明示して組み立てる。
 */
export function applyRefresh(
  prev: StoredToken,
  resp: RefreshResponse,
  now: Date,
): StoredToken {
  return {
    access_token: resp.access_token,
    expires_in: resp.expires_in,
    refresh_token: resp.refresh_token ?? prev.refresh_token,
    scope: prev.scope,
    token_type: prev.token_type,
    obtained_at: now.toISOString(),
  };
}

/**
 * 有効なアクセストークンを返す。期限切れなら refresh_token で更新し、トークンファイルへ書き戻す。
 * refresh に失敗した場合は auth コマンド (SKILL.md 参照) での再認可が必要な旨を添えた例外を投げる。
 */
export async function getValidToken(
  config: TokenConfig,
  fetchFn: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<StoredToken> {
  const token = await readTokenFile(config.tokenPath);
  if (!isExpired(token, now)) {
    return token;
  }
  let resp: RefreshResponse;
  try {
    resp = await requestRefreshToken(
      {
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        refreshToken: token.refresh_token,
      },
      fetchFn,
    );
  } catch (e) {
    throw new Error(
      `アクセストークンの更新に失敗した (${
        e instanceof Error ? e.message : String(e)
      })。refresh_token が失効している可能性がある。\`bun --config="${SCRIPTS_DIR}/bunfig.toml" --tsconfig-override="${SCRIPTS_DIR}/tsconfig.json" "${SCRIPTS_DIR}/cli/auth.ts"\` で再認可すること (localhost に届かない端末では auth-url と token <code> の組み合わせ)。`,
      { cause: e },
    );
  }
  const next = applyRefresh(token, resp, now);
  await writeTokenFile(config.tokenPath, next);
  return next;
}
