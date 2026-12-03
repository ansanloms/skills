import { Routes } from "discord-api-types/v10";
import type { RestLike } from "./client.ts";

/**
 * `DISCORD_ALLOWED_GUILD_IDS` (カンマ区切り) を読む。
 * 未設定・空文字は undefined (制限なし)。設定があるのに ID が 1 つも取れない値 (`,` 等) は
 * 空集合 (すべて拒否) にする。理由: 制限の意図があるのに全許可へ倒さない。
 */
export function loadAllowedGuildIds(
  env: NodeJS.ProcessEnv = process.env,
): ReadonlySet<string> | undefined {
  const raw = env.DISCORD_ALLOWED_GUILD_IDS;
  if (raw === undefined || raw.trim() === "") {
    return undefined;
  }
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== ""),
  );
}

/**
 * 書き込み系の送り先チャンネルが許可ギルドに属すか確かめる。
 * `allowed` が undefined なら何もしない。`guild_id` の無いチャンネル (DM 等) は拒否する。
 */
export async function assertAllowedChannel(
  rest: RestLike,
  channelId: string,
  allowed: ReadonlySet<string> | undefined = loadAllowedGuildIds(),
): Promise<void> {
  if (allowed === undefined) {
    return;
  }
  const ch = (await rest.get(Routes.channel(channelId))) as {
    guild_id?: string;
  };
  if (ch.guild_id === undefined || !allowed.has(ch.guild_id)) {
    throw new Error(
      `チャンネル ${channelId} は DISCORD_ALLOWED_GUILD_IDS に含まれないギルドのため書き込みを拒否した`,
    );
  }
}

/**
 * 対象メッセージが bot 自身の投稿か確かめる。違えば拒否する。
 * 理由: 編集・削除は自分の投稿のみを対象とする方針 (Manage Messages で他者の投稿を触らない)。
 */
export async function assertOwnMessage(
  rest: RestLike,
  channelId: string,
  messageId: string,
): Promise<void> {
  const me = (await rest.get(Routes.user())) as { id: string };
  const msg = (await rest.get(Routes.channelMessage(channelId, messageId))) as {
    author?: { id?: string };
  };
  if (msg.author?.id !== me.id) {
    throw new Error(
      `メッセージ ${messageId} は bot 自身の投稿ではないため操作を拒否した`,
    );
  }
}
