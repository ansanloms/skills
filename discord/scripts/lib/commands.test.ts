import { test } from "node:test";
import assert from "node:assert/strict";
import * as cmd from "./commands.ts";
import { fakeRest, type Call } from "./fake-rest.ts";

const open = (responses: Record<string, unknown> = {}) => {
  const f = fakeRest(responses);
  return { ...f, ctx: { rest: f.rest, allowed: undefined } };
};
const route = (c: Call) => `${c.method.toUpperCase()} ${c.route}`;
const query = (c: Call) => c.options?.query?.toString();

test("me: GET /users/@me", async () => {
  const { ctx, calls } = open();
  await cmd.me(ctx);
  assert.deepEqual(calls.map(route), ["GET /users/@me"]);
});

test("channels / channel / threads-active: ルートを組み立てる", async () => {
  const { ctx, calls } = open();
  await cmd.channels(ctx, { guild: "1" });
  await cmd.channel(ctx, { channel: "2" });
  await cmd.threadsActive(ctx, { guild: "1" });
  assert.deepEqual(calls.map(route), [
    "GET /guilds/1/channels",
    "GET /channels/2",
    "GET /guilds/1/threads/active",
  ]);
});

test("send: 短い本文は 1 回 POST。返信は message_reference", async () => {
  const { ctx, calls } = open();
  await cmd.send(ctx, { channel: "10", content: "hello", replyTo: "20" });
  assert.deepEqual(calls.map(route), ["POST /channels/10/messages"]);
  assert.deepEqual(calls[0]!.options?.body, {
    content: "hello",
    message_reference: { message_id: "20" },
  });
  assert.equal(calls[0]!.options?.files, undefined);
});

test("send: 2000 文字超は分割して直列送信。返信と添付は先頭チャンクのみ", async () => {
  const { ctx, calls } = open();
  const files = [{ name: "a.png", data: new Uint8Array([1]) }];
  const out = await cmd.send(ctx, {
    channel: "10",
    content: "a".repeat(4001),
    replyTo: "20",
    files,
  });
  assert.equal(calls.length, 3);
  assert.equal(out.length, 3);
  const bodies = calls.map((c) => c.options?.body as Record<string, unknown>);
  assert.deepEqual(
    bodies.map((b) => (b.content as string).length),
    [2000, 2000, 1],
  );
  assert.deepEqual(bodies[0]!.message_reference, { message_id: "20" });
  assert.equal(bodies[1]!.message_reference, undefined);
  assert.equal(calls[0]!.options?.files, files);
  assert.equal(calls[1]!.options?.files, undefined);
  assert.equal(calls[2]!.options?.files, undefined);
});

test("send: 絵文字だけの 2000 文字はコードポイントで数え 1 回で送る", async () => {
  const { ctx, calls } = open();
  await cmd.send(ctx, { channel: "10", content: "😀".repeat(2000) });
  assert.equal(calls.length, 1);
});

test("send: 添付のみ (本文なし) は content を付けず files を渡す", async () => {
  const { ctx, calls } = open();
  const files = [
    { name: "a.png", data: new Uint8Array([1]) },
    { name: "b.pdf", data: new Uint8Array([2]) },
  ];
  await cmd.send(ctx, { channel: "10", files });
  assert.deepEqual(calls[0]!.options?.body, {});
  assert.equal(calls[0]!.options?.files, files);
});

test("send: 本文も添付も無ければエラー (API を呼ばない)", async () => {
  const { ctx, calls } = open();
  await assert.rejects(cmd.send(ctx, { channel: "10" }), /いずれかが必要/);
  assert.equal(calls.length, 0);
});

test("send: 許可外ギルドは POST せずに拒否する", async () => {
  const { rest, calls } = fakeRest({ "GET /channels/10": { guild_id: "9" } });
  await assert.rejects(
    cmd.send(
      { rest, allowed: new Set(["1"]) },
      { channel: "10", content: "x" },
    ),
    /拒否/,
  );
  assert.deepEqual(calls.map(route), ["GET /channels/10"]);
});

test("send: 許可ギルドなら先に GET で確認してから POST", async () => {
  const { rest, calls } = fakeRest({ "GET /channels/10": { guild_id: "1" } });
  await cmd.send(
    { rest, allowed: new Set(["1"]) },
    { channel: "10", content: "x" },
  );
  assert.deepEqual(calls.map(route), [
    "GET /channels/10",
    "POST /channels/10/messages",
  ]);
});

test("messages: limit とページングをクエリにする", async () => {
  const { ctx, calls } = open();
  await cmd.messages(ctx, { channel: "10", limit: "100", before: "5" });
  assert.equal(route(calls[0]!), "GET /channels/10/messages");
  assert.equal(query(calls[0]!), "limit=100&before=5");
});

test("messages: クエリ無しなら query を付けない。before/after 同時指定はエラー", async () => {
  const { ctx, calls } = open();
  await cmd.messages(ctx, { channel: "10" });
  assert.equal(calls[0]!.options?.query, undefined);
  await assert.rejects(
    cmd.messages(ctx, { channel: "10", before: "1", after: "2" }),
    /1 つだけ/,
  );
});

test("message: GET /channels/{c}/messages/{m}", async () => {
  const { ctx, calls } = open();
  await cmd.message(ctx, { channel: "10", message: "20" });
  assert.deepEqual(calls.map(route), ["GET /channels/10/messages/20"]);
});

const own = {
  "GET /users/@me": { id: "5" },
  "GET /channels/10/messages/20": { author: { id: "5" } },
};
const others = {
  "GET /users/@me": { id: "5" },
  "GET /channels/10/messages/20": { author: { id: "6" } },
};

test("edit: 自分の投稿なら確認後に PATCH", async () => {
  const { ctx, calls } = open(own);
  await cmd.edit(ctx, { channel: "10", message: "20", content: "new" });
  assert.deepEqual(calls.map(route), [
    "GET /users/@me",
    "GET /channels/10/messages/20",
    "PATCH /channels/10/messages/20",
  ]);
  assert.deepEqual(calls[2]!.options?.body, { content: "new" });
});

test("edit: 他者の投稿は PATCH しない", async () => {
  const { ctx, calls } = open(others);
  await assert.rejects(
    cmd.edit(ctx, { channel: "10", message: "20", content: "x" }),
    /自身の投稿ではない/,
  );
  assert.equal(
    calls.some((c) => c.method === "patch"),
    false,
  );
});

test("edit: 2000 文字超・本文なしはエラー (API を呼ばない)", async () => {
  const { ctx, calls } = open(own);
  await assert.rejects(
    cmd.edit(ctx, { channel: "10", message: "20", content: "a".repeat(2001) }),
    /send で分割送信/,
  );
  await assert.rejects(cmd.edit(ctx, { channel: "10", message: "20" }), /必要/);
  assert.equal(calls.length, 0);
});

test("delete: 自分の投稿なら DELETE、他者なら拒否", async () => {
  const a = open(own);
  await cmd.del(a.ctx, { channel: "10", message: "20" });
  assert.equal(route(a.calls.at(-1)!), "DELETE /channels/10/messages/20");
  const b = open(others);
  await assert.rejects(
    cmd.del(b.ctx, { channel: "10", message: "20" }),
    /拒否/,
  );
  assert.equal(
    b.calls.some((c) => c.method === "delete"),
    false,
  );
});

test("react: 絵文字を URL エンコードして PUT .../@me", async () => {
  const { ctx, calls } = open();
  await cmd.react(ctx, { channel: "10", message: "20", emoji: "👍" });
  assert.equal(
    route(calls[0]!),
    `PUT /channels/10/messages/20/reactions/${encodeURIComponent("👍")}/@me`,
  );
  await cmd.react(ctx, { channel: "10", message: "20", emoji: "party:123" });
  assert.equal(
    route(calls[1]!),
    "PUT /channels/10/messages/20/reactions/party%3A123/@me",
  );
});

test("pin / unpin: /channels/{c}/messages/pins/{m}", async () => {
  const { ctx, calls } = open();
  await cmd.pin(ctx, { channel: "10", message: "20" });
  await cmd.unpin(ctx, { channel: "10", message: "20" });
  assert.deepEqual(calls.map(route), [
    "PUT /channels/10/messages/pins/20",
    "DELETE /channels/10/messages/pins/20",
  ]);
});

test("pins: GET /channels/{c}/messages/pins と limit・before", async () => {
  const { ctx, calls } = open();
  await cmd.pins(ctx, {
    channel: "10",
    limit: "50",
    before: "2026-01-01T00:00:00Z",
  });
  assert.equal(route(calls[0]!), "GET /channels/10/messages/pins");
  assert.equal(query(calls[0]!), "limit=50&before=2026-01-01T00%3A00%3A00Z");
  await assert.rejects(cmd.pins(ctx, { channel: "10", limit: "51" }), /1〜50/);
});

test("thread-create: チャンネル直下は type 付きで POST (既定 public=11、private=12)", async () => {
  const { ctx, calls } = open();
  await cmd.threadCreate(ctx, { channel: "10", name: "t" });
  await cmd.threadCreate(ctx, {
    channel: "10",
    name: "t",
    type: "private",
    autoArchive: "60",
  });
  assert.equal(route(calls[0]!), "POST /channels/10/threads");
  assert.deepEqual(calls[0]!.options?.body, { name: "t", type: 11 });
  assert.deepEqual(calls[1]!.options?.body, {
    name: "t",
    type: 12,
    auto_archive_duration: 60,
  });
});

test("thread-create: --message では派生ルートで type を付けない", async () => {
  const { ctx, calls } = open();
  await cmd.threadCreate(ctx, {
    channel: "10",
    name: "t",
    message: "20",
    type: "private",
    autoArchive: "1440",
  });
  assert.equal(route(calls[0]!), "POST /channels/10/messages/20/threads");
  assert.deepEqual(calls[0]!.options?.body, {
    name: "t",
    auto_archive_duration: 1440,
  });
});

test("thread-create: 名前が空・101 文字・auto-archive 不正はエラー", async () => {
  const { ctx, calls } = open();
  await assert.rejects(cmd.threadCreate(ctx, { channel: "10" }), /--name/);
  await assert.rejects(
    cmd.threadCreate(ctx, { channel: "10", name: "a".repeat(101) }),
    /100/,
  );
  await assert.rejects(
    cmd.threadCreate(ctx, { channel: "10", name: "t", autoArchive: "5" }),
    /auto-archive/,
  );
  assert.equal(calls.length, 0);
});

test("thread-rename: PATCH /channels/{thread} {name}", async () => {
  const { ctx, calls } = open();
  await cmd.threadRename(ctx, { thread: "30", name: "新" });
  assert.equal(route(calls[0]!), "PATCH /channels/30");
  assert.deepEqual(calls[0]!.options?.body, { name: "新" });
});

test("threads-archived: public 既定、--private で private。before をクエリに", async () => {
  const { ctx, calls } = open();
  await cmd.threadsArchived(ctx, { channel: "10" });
  await cmd.threadsArchived(ctx, {
    channel: "10",
    private: true,
    before: "2026-01-01T00:00:00Z",
  });
  assert.equal(route(calls[0]!), "GET /channels/10/threads/archived/public");
  assert.equal(route(calls[1]!), "GET /channels/10/threads/archived/private");
  assert.equal(query(calls[1]!), "before=2026-01-01T00%3A00%3A00Z");
});

test("members / members-search: ルートとクエリ", async () => {
  const { ctx, calls } = open();
  await cmd.members(ctx, { guild: "1", limit: "1000", after: "7" });
  await cmd.membersSearch(ctx, { guild: "1", query: "loms", limit: "10" });
  assert.equal(route(calls[0]!), "GET /guilds/1/members");
  assert.equal(query(calls[0]!), "limit=1000&after=7");
  assert.equal(route(calls[1]!), "GET /guilds/1/members/search");
  assert.equal(query(calls[1]!), "query=loms&limit=10");
  await assert.rejects(
    cmd.members(ctx, { guild: "1", limit: "1001" }),
    /1〜1000/,
  );
  await assert.rejects(cmd.membersSearch(ctx, { guild: "1" }), /--query/);
});

test("書き込み系はすべて許可外ギルドで拒否する", async () => {
  const f = fakeRest({
    "GET /channels/10": { guild_id: "9" },
    "GET /channels/30": { guild_id: "9" },
  });
  const ctx = { rest: f.rest, allowed: new Set(["1"]) };
  const ops = [
    cmd.edit(ctx, { channel: "10", message: "20", content: "x" }),
    cmd.del(ctx, { channel: "10", message: "20" }),
    cmd.react(ctx, { channel: "10", message: "20", emoji: "👍" }),
    cmd.pin(ctx, { channel: "10", message: "20" }),
    cmd.unpin(ctx, { channel: "10", message: "20" }),
    cmd.threadCreate(ctx, { channel: "10", name: "t" }),
    cmd.threadRename(ctx, { thread: "30", name: "t" }),
  ];
  for (const op of ops) {
    await assert.rejects(op, /DISCORD_ALLOWED_GUILD_IDS/);
  }
  assert.equal(
    f.calls.every((c) => c.method === "get"),
    true,
  );
});

test("読み取り系は許可リストの影響を受けない", async () => {
  const f = fakeRest();
  const ctx = { rest: f.rest, allowed: new Set<string>() };
  await cmd.messages(ctx, { channel: "10" });
  assert.deepEqual(f.calls.map(route), ["GET /channels/10/messages"]);
});

test("pins / threads-archived: --before が ISO 8601 でなければ request せず拒否", async () => {
  const { ctx, calls } = open();
  for (const bad of ["yesterday", "2026-01-01", "123456789012345678", ""]) {
    await assert.rejects(
      cmd.pins(ctx, { channel: "10", before: bad }),
      /ISO 8601/,
    );
    await assert.rejects(
      cmd.threadsArchived(ctx, { channel: "10", before: bad }),
      /ISO 8601/,
    );
  }
  assert.equal(calls.length, 0);
});

test("send: 分割送信が途中で失敗したら送信済みの作成メッセージを PartialSendError に載せる", async () => {
  const f = fakeRest();
  let n = 0;
  const rest = {
    ...f.rest,
    post: async () => {
      n += 1;
      if (n === 2) {
        throw new Error("boom");
      }
      return { id: `m${n}` };
    },
  };
  await assert.rejects(
    cmd.send(
      { rest, allowed: undefined },
      {
        channel: "10",
        content: "a".repeat(4001),
      },
    ),
    (e: unknown) =>
      e instanceof cmd.PartialSendError &&
      e.message === "boom" &&
      JSON.stringify(e.created) === JSON.stringify([{ id: "m1" }]),
  );
});

test("send: 先頭チャンクの失敗は PartialSendError にせずそのまま投げる", async () => {
  const f = fakeRest();
  const rest = {
    ...f.rest,
    post: async () => {
      throw new Error("first");
    },
  };
  await assert.rejects(
    cmd.send({ rest, allowed: undefined }, { channel: "10", content: "a" }),
    (e: unknown) =>
      !(e instanceof cmd.PartialSendError) && (e as Error).message === "first",
  );
});
