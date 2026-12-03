#!/usr/bin/env node
import { cli, define } from "gunshi";
import { createRest, UPLOAD_TIMEOUT_MS } from "../lib/client.ts";
import * as cmd from "../lib/commands.ts";
import { readAttachments, resolveContent } from "../lib/content.ts";
import { loadAllowedGuildIds } from "../lib/guard.ts";
import { formatError, formatResult } from "../lib/output.ts";
import { findUnknownOption } from "../lib/strict.ts";

/**
 * Discord REST API の操作 CLI。サブコマンドごとに 1 つの API 呼び出し (send は分割送信) を行い、
 * Discord の応答 body を JSON でそのまま標準出力へ出す。トークンは環境変数 DISCORD_BOT_TOKEN からのみ読む。
 * 失敗は標準エラー出力へ出し exit 1。
 */

const str = (description: string) =>
  ({ type: "string", description, toKebab: true }) as const;

const channelArg = str("チャンネル ID (スレッドも可)");
const messageArg = str("メッセージ ID");
const guildArg = str("ギルド ID");
const contentArgs = {
  content: str("本文 (--content-file と排他)"),
  contentFile: str("本文を読む絶対パス。- で標準入力 (--content と排他)"),
} as const;

/** 実処理を走らせ、結果を stdout・失敗を stderr (exit 1) に出す。 */
async function exec(
  fn: (ctx: cmd.Ctx) => Promise<unknown>,
  opts: { writeTimeout?: number } = {},
): Promise<void> {
  try {
    const rest = createRest(process.env, opts);
    const result = await fn({ rest, allowed: loadAllowedGuildIds() });
    const out = formatResult(result);
    if (out !== undefined) {
      console.log(out);
    }
  } catch (e) {
    const token = process.env.DISCORD_BOT_TOKEN;
    if (e instanceof cmd.PartialSendError) {
      // 送信済みチャンクの ID を失わないよう、作成済みの配列は標準出力へ出す。
      console.log(formatResult(e.created));
      console.error(formatError(e.cause, token));
    } else {
      console.error(formatError(e, token));
    }
    process.exitCode = 1;
  }
}

const subCommands = {
  me: define({
    name: "me",
    description: "bot 自身のユーザ情報 (GET /users/@me)",
    run: () => exec((c) => cmd.me(c)),
  }),
  channels: define({
    name: "channels",
    description: "ギルドのチャンネル一覧",
    args: { guild: guildArg },
    run: (ctx) => exec((c) => cmd.channels(c, ctx.values)),
  }),
  channel: define({
    name: "channel",
    description: "チャンネル情報",
    args: { channel: channelArg },
    run: (ctx) => exec((c) => cmd.channel(c, ctx.values)),
  }),
  send: define({
    name: "send",
    description:
      "メッセージ送信。2000 文字超は分割して直列に送り、作成メッセージの配列を出す",
    args: {
      channel: channelArg,
      ...contentArgs,
      replyTo: str("返信先メッセージ ID (先頭チャンクのみ)"),
      file: {
        type: "string",
        multiple: true,
        description: "添付する絶対パス (複数回指定可。先頭チャンクのみ)",
      },
    },
    run: (ctx) =>
      exec(
        async (c) => {
          const content = await resolveContent(ctx.values);
          const files = await readAttachments(ctx.values.file ?? []);
          return cmd.send(c, {
            channel: ctx.values.channel,
            content,
            replyTo: ctx.values.replyTo,
            files,
          });
        },
        (ctx.values.file ?? []).length > 0
          ? { writeTimeout: UPLOAD_TIMEOUT_MS }
          : {},
      ),
  }),
  messages: define({
    name: "messages",
    description: "メッセージ履歴 (新しい順)",
    args: {
      channel: channelArg,
      limit: str("件数 1〜100 (既定 50)"),
      before: str("このメッセージ ID より前"),
      after: str("このメッセージ ID より後"),
      around: str("このメッセージ ID の前後"),
    },
    run: (ctx) => exec((c) => cmd.messages(c, ctx.values)),
  }),
  message: define({
    name: "message",
    description: "単一メッセージ取得",
    args: { channel: channelArg, message: messageArg },
    run: (ctx) => exec((c) => cmd.message(c, ctx.values)),
  }),
  edit: define({
    name: "edit",
    description: "自分の投稿の本文を置き換える (他者の投稿は拒否)",
    args: { channel: channelArg, message: messageArg, ...contentArgs },
    run: (ctx) =>
      exec(async (c) =>
        cmd.edit(c, {
          channel: ctx.values.channel,
          message: ctx.values.message,
          content: await resolveContent(ctx.values),
        }),
      ),
  }),
  delete: define({
    name: "delete",
    description: "自分の投稿を削除する (他者の投稿は拒否)",
    args: { channel: channelArg, message: messageArg },
    run: (ctx) => exec((c) => cmd.del(c, ctx.values)),
  }),
  react: define({
    name: "react",
    description: "リアクション付与 (Unicode 絵文字か name:id)",
    args: {
      channel: channelArg,
      message: messageArg,
      emoji: str("絵文字。Unicode か カスタムの name:id"),
    },
    run: (ctx) => exec((c) => cmd.react(c, ctx.values)),
  }),
  pin: define({
    name: "pin",
    description: "メッセージをピン止め",
    args: { channel: channelArg, message: messageArg },
    run: (ctx) => exec((c) => cmd.pin(c, ctx.values)),
  }),
  unpin: define({
    name: "unpin",
    description: "ピン止めを解除",
    args: { channel: channelArg, message: messageArg },
    run: (ctx) => exec((c) => cmd.unpin(c, ctx.values)),
  }),
  pins: define({
    name: "pins",
    description: "ピン一覧",
    args: {
      channel: channelArg,
      limit: str("件数 1〜50"),
      before: str("このピン止め日時 (ISO 8601) より前"),
    },
    run: (ctx) => exec((c) => cmd.pins(c, ctx.values)),
  }),
  "thread-create": define({
    name: "thread-create",
    description:
      "スレッド作成。--message があればそのメッセージから派生 (--type は無視)",
    args: {
      channel: channelArg,
      name: str("スレッド名 (1〜100 文字)"),
      message: str("起点にするメッセージ ID"),
      type: str("public (既定) か private"),
      autoArchive: str("自動アーカイブ分数 60/1440/4320/10080"),
    },
    run: (ctx) => exec((c) => cmd.threadCreate(c, ctx.values)),
  }),
  "thread-rename": define({
    name: "thread-rename",
    description: "スレッド名の変更",
    args: { thread: str("スレッド ID"), name: str("新しい名前 (1〜100 文字)") },
    run: (ctx) => exec((c) => cmd.threadRename(c, ctx.values)),
  }),
  "threads-active": define({
    name: "threads-active",
    description: "ギルドのアクティブなスレッド一覧",
    args: { guild: guildArg },
    run: (ctx) => exec((c) => cmd.threadsActive(c, ctx.values)),
  }),
  "threads-archived": define({
    name: "threads-archived",
    description: "チャンネルのアーカイブ済みスレッド一覧",
    args: {
      channel: channelArg,
      private: {
        type: "boolean",
        description: "非公開アーカイブを取る (既定は公開)",
      },
      before: str("このアーカイブ日時 (ISO 8601) より前"),
    },
    run: (ctx) => exec((c) => cmd.threadsArchived(c, ctx.values)),
  }),
  members: define({
    name: "members",
    description: "ギルドのメンバー一覧 (Server Members Intent が要る)",
    args: {
      guild: guildArg,
      limit: str("件数 1〜1000 (既定 1)"),
      after: str("このユーザ ID より後"),
    },
    run: (ctx) => exec((c) => cmd.members(c, ctx.values)),
  }),
  "members-search": define({
    name: "members-search",
    description: "メンバー検索 (ユーザ名・ニックネームへの前方一致)",
    args: {
      guild: guildArg,
      query: str("検索語"),
      limit: str("件数 1〜1000 (既定 1)"),
    },
    run: (ctx) => exec((c) => cmd.membersSearch(c, ctx.values)),
  }),
};

const entry = define({
  name: "discord",
  description: "Discord REST API の操作 (bot トークンは DISCORD_BOT_TOKEN)",
  run: async () => {
    await cli(["--help"], entry, {
      name: "discord",
      subCommands,
      renderHeader: null,
    });
  },
});

const argv = process.argv.slice(2);
const unknown = findUnknownOption(argv, subCommands);
if (unknown !== undefined) {
  console.error(`未知のオプション ${unknown} (綴りは --help で確認する)`);
  process.exitCode = 1;
} else {
  try {
    await cli(argv, entry, {
      name: "discord",
      subCommands,
      renderHeader: null,
      // 引数エラーは下の catch で 1 行だけ stderr へ出す (gunshi の既定は stdout に出す)。
      renderValidationErrors: null,
    });
  } catch (e) {
    const first = e instanceof AggregateError ? e.errors[0] : e;
    console.error(first instanceof Error ? first.message : String(first));
    process.exitCode = 1;
  }
}
