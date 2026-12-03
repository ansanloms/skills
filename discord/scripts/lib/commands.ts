import type { RawFile } from "@discordjs/rest";
import { ChannelType, Routes } from "discord-api-types/v10";
import type { RestLike } from "./client.ts";
import {
  buildQuery,
  parseChoice,
  parseEmoji,
  parseIntInRange,
  parseIsoDateTime,
  parseOptionalSnowflake,
  parseSnowflake,
  requireNonEmpty,
} from "./args.ts";
import { assertAllowedChannel, assertOwnMessage } from "./guard.ts";
import { countCodePoints, MESSAGE_LIMIT, splitContent } from "./split.ts";

/**
 * 各サブコマンドの実処理。CLI 層 (cli/discord.ts) は引数を読んでここへ渡すだけにし、
 * REST を注入できるようにしてネットワーク無しで検証する。
 * 書き込み系は先に引数を検証し、続けて送り先ギルドの制限 (assertAllowedChannel) を通してから送る。
 */
export type Ctx = {
  rest: RestLike;
  /** `DISCORD_ALLOWED_GUILD_IDS` の解釈結果。undefined は制限なし。 */
  allowed: ReadonlySet<string> | undefined;
};

export async function me(ctx: Ctx): Promise<unknown> {
  return ctx.rest.get(Routes.user());
}

export async function channels(
  ctx: Ctx,
  a: { guild?: string },
): Promise<unknown> {
  return ctx.rest.get(Routes.guildChannels(parseSnowflake("guild", a.guild)));
}

export async function channel(
  ctx: Ctx,
  a: { channel?: string },
): Promise<unknown> {
  return ctx.rest.get(Routes.channel(parseSnowflake("channel", a.channel)));
}

export type SendArgs = {
  channel?: string;
  content?: string | undefined;
  replyTo?: string;
  files?: RawFile[];
};

/**
 * 2000 文字 (コードポイント) ごとに分割し、直列に送る。
 * 返信 (`message_reference`) と添付は先頭チャンクのみ。作成されたメッセージの配列を返す。
 */
export async function send(ctx: Ctx, a: SendArgs): Promise<unknown[]> {
  const channelId = parseSnowflake("channel", a.channel);
  const replyTo = parseOptionalSnowflake("reply-to", a.replyTo);
  const files = a.files ?? [];
  const chunks = splitContent(a.content ?? "");
  if (chunks.length === 0 && files.length === 0) {
    throw new Error("--content・--content-file・--file のいずれかが必要");
  }
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);

  const bodies: (string | undefined)[] =
    chunks.length === 0 ? [undefined] : chunks;
  const created: unknown[] = [];
  for (const [i, chunk] of bodies.entries()) {
    const body: Record<string, unknown> = {};
    if (chunk !== undefined) {
      body.content = chunk;
    }
    if (i === 0 && replyTo !== undefined) {
      body.message_reference = { message_id: replyTo };
    }
    try {
      created.push(
        await ctx.rest.post(Routes.channelMessages(channelId), {
          body,
          ...(i === 0 && files.length > 0 ? { files } : {}),
        }),
      );
    } catch (cause) {
      if (created.length > 0) {
        throw new PartialSendError(created, cause);
      }
      throw cause;
    }
  }
  return created;
}

/** 分割送信が途中で失敗した。送信済みチャンクの作成メッセージを `created` に持つ。 */
export class PartialSendError extends Error {
  readonly created: unknown[];
  readonly cause: unknown;
  constructor(created: unknown[], cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.created = created;
    this.cause = cause;
  }
}

export async function messages(
  ctx: Ctx,
  a: {
    channel?: string;
    limit?: string;
    before?: string;
    after?: string;
    around?: string;
  },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const before = parseOptionalSnowflake("before", a.before);
  const after = parseOptionalSnowflake("after", a.after);
  const around = parseOptionalSnowflake("around", a.around);
  if ([before, after, around].filter((x) => x !== undefined).length > 1) {
    throw new Error("--before・--after・--around は 1 つだけ指定できる");
  }
  const query = buildQuery({
    limit: parseIntInRange("limit", a.limit, 1, 100),
    before,
    after,
    around,
  });
  return ctx.rest.get(Routes.channelMessages(channelId), { query });
}

export async function message(
  ctx: Ctx,
  a: { channel?: string; message?: string },
): Promise<unknown> {
  return ctx.rest.get(
    Routes.channelMessage(
      parseSnowflake("channel", a.channel),
      parseSnowflake("message", a.message),
    ),
  );
}

/** 編集後の本文は 1 メッセージに収まる範囲のみ。超える場合は分割送信 (send) へ回す。 */
export async function edit(
  ctx: Ctx,
  a: { channel?: string; message?: string; content?: string | undefined },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const messageId = parseSnowflake("message", a.message);
  if (a.content === undefined || a.content === "") {
    throw new Error(
      "--content か --content-file が必要 (空の本文には編集できない)",
    );
  }
  if (countCodePoints(a.content) > MESSAGE_LIMIT) {
    throw new Error(
      `本文が ${MESSAGE_LIMIT} 文字を超えるため編集しない。新規メッセージとして send で分割送信する`,
    );
  }
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);
  await assertOwnMessage(ctx.rest, channelId, messageId);
  return ctx.rest.patch(Routes.channelMessage(channelId, messageId), {
    body: { content: a.content },
  });
}

export async function del(
  ctx: Ctx,
  a: { channel?: string; message?: string },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const messageId = parseSnowflake("message", a.message);
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);
  await assertOwnMessage(ctx.rest, channelId, messageId);
  return ctx.rest.delete(Routes.channelMessage(channelId, messageId));
}

export async function react(
  ctx: Ctx,
  a: { channel?: string; message?: string; emoji?: string },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const messageId = parseSnowflake("message", a.message);
  const emoji = parseEmoji(a.emoji);
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);
  return ctx.rest.put(
    Routes.channelMessageOwnReaction(
      channelId,
      messageId,
      encodeURIComponent(emoji),
    ),
  );
}

export async function pin(
  ctx: Ctx,
  a: { channel?: string; message?: string },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const messageId = parseSnowflake("message", a.message);
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);
  return ctx.rest.put(Routes.channelMessagesPin(channelId, messageId));
}

export async function unpin(
  ctx: Ctx,
  a: { channel?: string; message?: string },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const messageId = parseSnowflake("message", a.message);
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);
  return ctx.rest.delete(Routes.channelMessagesPin(channelId, messageId));
}

export async function pins(
  ctx: Ctx,
  a: { channel?: string; limit?: string; before?: string },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const query = buildQuery({
    limit: parseIntInRange("limit", a.limit, 1, 50),
    before: parseIsoDateTime("before", a.before),
  });
  return ctx.rest.get(Routes.channelMessagesPins(channelId), { query });
}

const AUTO_ARCHIVE = [60, 1440, 4320, 10080] as const;

function parseThreadName(value: string | undefined): string {
  const name = requireNonEmpty("name", value);
  if (countCodePoints(name) > 100) {
    throw new Error("--name は 1〜100 文字で指定する");
  }
  return name;
}

/** `--message` があればそのメッセージから派生 (`--type` は無視)。無ければチャンネル直下に作る。 */
export async function threadCreate(
  ctx: Ctx,
  a: {
    channel?: string;
    name?: string;
    message?: string;
    type?: string;
    autoArchive?: string;
  },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const name = parseThreadName(a.name);
  const messageId = parseOptionalSnowflake("message", a.message);
  const type = parseChoice("type", a.type, ["public", "private"] as const);
  const autoArchive = parseChoice("auto-archive", a.autoArchive, AUTO_ARCHIVE);
  await assertAllowedChannel(ctx.rest, channelId, ctx.allowed);

  const body: Record<string, unknown> = { name };
  if (autoArchive !== undefined) {
    body.auto_archive_duration = autoArchive;
  }
  if (messageId !== undefined) {
    return ctx.rest.post(Routes.threads(channelId, messageId), { body });
  }
  body.type =
    type === "private" ? ChannelType.PrivateThread : ChannelType.PublicThread;
  return ctx.rest.post(Routes.threads(channelId), { body });
}

export async function threadRename(
  ctx: Ctx,
  a: { thread?: string; name?: string },
): Promise<unknown> {
  const threadId = parseSnowflake("thread", a.thread);
  const name = parseThreadName(a.name);
  await assertAllowedChannel(ctx.rest, threadId, ctx.allowed);
  return ctx.rest.patch(Routes.channel(threadId), { body: { name } });
}

export async function threadsActive(
  ctx: Ctx,
  a: { guild?: string },
): Promise<unknown> {
  return ctx.rest.get(
    Routes.guildActiveThreads(parseSnowflake("guild", a.guild)),
  );
}

export async function threadsArchived(
  ctx: Ctx,
  a: { channel?: string; private?: boolean; before?: string },
): Promise<unknown> {
  const channelId = parseSnowflake("channel", a.channel);
  const query = buildQuery({ before: parseIsoDateTime("before", a.before) });
  return ctx.rest.get(
    Routes.channelThreads(channelId, a.private === true ? "private" : "public"),
    { query },
  );
}

export async function members(
  ctx: Ctx,
  a: { guild?: string; limit?: string; after?: string },
): Promise<unknown> {
  const guildId = parseSnowflake("guild", a.guild);
  const query = buildQuery({
    limit: parseIntInRange("limit", a.limit, 1, 1000),
    after: parseOptionalSnowflake("after", a.after),
  });
  return ctx.rest.get(Routes.guildMembers(guildId), { query });
}

export async function membersSearch(
  ctx: Ctx,
  a: { guild?: string; query?: string; limit?: string },
): Promise<unknown> {
  const guildId = parseSnowflake("guild", a.guild);
  const query = buildQuery({
    query: requireNonEmpty("query", a.query),
    limit: parseIntInRange("limit", a.limit, 1, 1000),
  });
  return ctx.rest.get(Routes.guildMembersSearch(guildId), { query });
}
