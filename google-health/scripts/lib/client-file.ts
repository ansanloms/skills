/**
 * OAuth client (Google Cloud からダウンロードした client JSON) の検査・取り込み・読み込み。
 * 取り込んだ写しは configDir 配下に置き、以後のコマンドはそれを読む。
 * エラー文に client_secret の値を載せない (JSON.parse の例外メッセージも入力の断片を含み得るため載せない)。
 */
import { mkdir, open, rename, unlink } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { dirname, resolve } from "node:path";

/** この package の scripts ディレクトリ (エラー文のコマンド案内用)。 */
const SCRIPTS_DIR = resolve(import.meta.dirname, "..");

export type ClientCredentials = {
  clientId: string;
  clientSecret: string;
};

/** client JSON の本文を検査して client_id・client_secret を取り出す。Desktop app 型 (`installed`) だけを受け付ける。 */
export function parseClientJson(text: string, path: string): ClientCredentials {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(
      `OAuth client ファイル (${path}) が JSON として解釈できない`,
    );
  }
  const top =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : undefined;
  const installed = top?.["installed"];
  if (
    typeof installed !== "object" ||
    installed === null ||
    Array.isArray(installed)
  ) {
    throw new Error(
      `OAuth client ファイル (${path}) に installed が無い。Desktop app 型の OAuth client の JSON だけを受け付ける`,
    );
  }
  const rec = installed as Record<string, unknown>;
  for (const key of ["client_id", "client_secret"] as const) {
    const value = rec[key];
    if (typeof value !== "string" || value === "") {
      throw new Error(
        `OAuth client ファイル (${path}) の installed.${key} が空でない文字列でない`,
      );
    }
  }
  return {
    clientId: rec["client_id"] as string,
    clientSecret: rec["client_secret"] as string,
  };
}

/** 取り込み済みの client ファイルを読む。ファイルが無ければ auth-setup を案内する例外、それ以外で読めなければ path とエラー内容を含む例外。 */
export async function readClientFile(path: string): Promise<ClientCredentials> {
  let text: string;
  try {
    text = await Bun.file(path).text();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        `OAuth client が未設定 (${path} が読めない)。先に \`bun --config="${SCRIPTS_DIR}/bunfig.toml" --tsconfig-override="${SCRIPTS_DIR}/tsconfig.json" "${SCRIPTS_DIR}/cli/auth-setup.ts" --oauth-client-file <ダウンロードした JSON>\` を実行する`,
        { cause: e },
      );
    }
    throw new Error(
      `OAuth client ファイル (${path}) が読めない: ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
  return parseClientJson(text, path);
}

/**
 * ダウンロードした client JSON を検査し、destPath へ写す (パーミッション 0o600、親ディレクトリは 0o700 で作成)。
 * 内容は元のテキストのまま書く。`<dest>.tmp` へ書いて rename で置き換える。既存の写しは上書きする。
 */
export async function importClientFile(
  srcPath: string,
  destPath: string,
): Promise<void> {
  let text: string;
  try {
    text = await Bun.file(srcPath).text();
  } catch (e) {
    throw new Error(
      `OAuth client ファイル (${srcPath}) が読めない: ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
  parseClientJson(text, srcPath);

  await mkdir(dirname(destPath), { recursive: true, mode: 0o700 });
  const tmpPath = `${destPath}.tmp`;
  let file: FileHandle;
  try {
    file = await open(tmpPath, "wx", 0o600);
  } catch (e) {
    throw new Error(
      `OAuth client の写し (${destPath}) が書けない (${tmpPath} が残っている場合は削除して再実行する): ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
  try {
    await file.writeFile(text);
    await file.close();
    await rename(tmpPath, destPath);
  } catch (e) {
    await file.close().catch(() => {});
    await unlink(tmpPath).catch(() => {});
    throw new Error(
      `OAuth client の写し (${destPath}) が書けない: ${
        e instanceof Error ? e.message : String(e)
      }`,
      { cause: e },
    );
  }
}
