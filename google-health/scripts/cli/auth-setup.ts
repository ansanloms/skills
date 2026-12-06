#!/usr/bin/env node
import { cli, define } from "gunshi";
import { clientPath } from "../lib/config.ts";
import { importClientFile } from "../lib/client-file.ts";

const command = define({
  name: "auth-setup",
  description:
    "Google Cloud からダウンロードした OAuth client の JSON (Desktop app 型) を検査し、以後のコマンドが読む場所へ取り込む。初回に 1 回だけ実行する",
  args: {
    "oauth-client-file": {
      type: "string",
      description: "ダウンロードした OAuth client の JSON ファイルのパス",
    },
  },
  run: async (ctx) => {
    const src = ctx.values["oauth-client-file"];
    if (src === undefined || src === "") {
      console.error("usage: auth-setup --oauth-client-file <path>");
      process.exit(1);
    }

    try {
      const dest = clientPath();
      await importClientFile(src, dest);
      console.log(JSON.stringify({ client_path: dest }, null, 2));
    } catch (e) {
      console.error(e instanceof Error ? e.message : String(e));
      process.exit(1);
    }
  },
});

await cli(process.argv.slice(2), command);
