// Google Cloud からダウンロードした OAuth client の JSON (Desktop app 型) を検査し、以後のコマンドが読む場所へ取り込む。初回に 1 回だけ実行する
import { isAbsolute } from "node:path";
import { exitUsage, parseCliArgs } from "../lib/args.ts";
import { clientPath } from "../lib/config.ts";
import { importClientFile } from "../lib/client-file.ts";

const USAGE = "usage: auth-setup --oauth-client-file <絶対パス>";

const { values } = parseCliArgs(
  {
    // ダウンロードした OAuth client の JSON ファイルのパス
    "oauth-client-file": { type: "string" },
  },
  USAGE,
);

const src = values["oauth-client-file"];
if (src === undefined || src === "") {
  exitUsage(USAGE);
}
if (!isAbsolute(src)) {
  exitUsage(
    USAGE,
    `--oauth-client-file は絶対パスで指定する (相対パスは scripts ディレクトリ基準で解決されるため): ${src}`,
  );
}

try {
  const dest = clientPath();
  await importClientFile(src, dest);
  console.log(JSON.stringify({ client_path: dest }, null, 2));
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
