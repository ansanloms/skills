import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assertAllowedChannel,
  assertOwnMessage,
  loadAllowedGuildIds,
} from "./guard.ts";
import { fakeRest } from "./fake-rest.ts";

test("loadAllowedGuildIds: 未設定・空文字は undefined (制限なし)", () => {
  assert.equal(loadAllowedGuildIds({}), undefined);
  assert.equal(
    loadAllowedGuildIds({ DISCORD_ALLOWED_GUILD_IDS: "" }),
    undefined,
  );
  assert.equal(
    loadAllowedGuildIds({ DISCORD_ALLOWED_GUILD_IDS: "  " }),
    undefined,
  );
});

test("loadAllowedGuildIds: カンマ区切りを空白を除いて集合にする", () => {
  const set = loadAllowedGuildIds({ DISCORD_ALLOWED_GUILD_IDS: "1, 2 ,3" });
  assert.deepEqual([...set!], ["1", "2", "3"]);
});

test("loadAllowedGuildIds: ID が取れない設定値は空集合 (すべて拒否)", () => {
  const set = loadAllowedGuildIds({ DISCORD_ALLOWED_GUILD_IDS: "," });
  assert.equal(set?.size, 0);
});

test("assertAllowedChannel: 未設定なら API を呼ばず通す", async () => {
  const { rest, calls } = fakeRest();
  await assertAllowedChannel(rest, "10", undefined);
  assert.equal(calls.length, 0);
});

test("assertAllowedChannel: 許可ギルドのチャンネルは通す", async () => {
  const { rest, calls } = fakeRest({ "GET /channels/10": { guild_id: "1" } });
  await assertAllowedChannel(rest, "10", new Set(["1", "2"]));
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.route}`),
    ["get /channels/10"],
  );
});

test("assertAllowedChannel: 許可外ギルドは拒否", async () => {
  const { rest } = fakeRest({ "GET /channels/10": { guild_id: "9" } });
  await assert.rejects(
    assertAllowedChannel(rest, "10", new Set(["1"])),
    /DISCORD_ALLOWED_GUILD_IDS/,
  );
});

test("assertAllowedChannel: guild_id の無い (DM) チャンネルは拒否", async () => {
  const { rest } = fakeRest({ "GET /channels/10": { type: 1 } });
  await assert.rejects(
    assertAllowedChannel(rest, "10", new Set(["1"])),
    /拒否/,
  );
});

test("assertOwnMessage: 自分の投稿は通す", async () => {
  const { rest } = fakeRest({
    "GET /users/@me": { id: "5" },
    "GET /channels/10/messages/20": { author: { id: "5" } },
  });
  await assertOwnMessage(rest, "10", "20");
});

test("assertOwnMessage: 他者の投稿は拒否", async () => {
  const { rest } = fakeRest({
    "GET /users/@me": { id: "5" },
    "GET /channels/10/messages/20": { author: { id: "6" } },
  });
  await assert.rejects(
    assertOwnMessage(rest, "10", "20"),
    /bot 自身の投稿ではない/,
  );
});
