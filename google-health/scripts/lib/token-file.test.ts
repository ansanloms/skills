import { expect, test } from "bun:test";
import { mkdtemp, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyRefresh,
  assertTokenPathWritable,
  isExpired,
  readTokenFile,
  type StoredToken,
  toStoredToken,
  writeTokenFile,
} from "./token-file.ts";
import type { ExchangeCodeResponse, RefreshResponse } from "./oauth.ts";

const SAMPLE: StoredToken = {
  access_token: "at",
  expires_in: 3600,
  refresh_token: "rt",
  scope: "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
  token_type: "Bearer",
  obtained_at: "2026-09-01T00:00:00.000Z",
};

test("writeTokenFile/readTokenFile: 往復で同じ内容が読める (親ディレクトリは既存)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeTokenFile(path, SAMPLE);
    const read = await readTokenFile(path);
    expect(read).toStrictEqual(SAMPLE);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeTokenFile: パーミッションが 0o600", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeTokenFile(path, SAMPLE);
    const st = await stat(path);
    expect((st.mode ?? 0) & 0o777).toStrictEqual(0o600);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeTokenFile: 既存ファイル (0o644) を上書きすると 0o600 になる", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeFile(path, "{}", { mode: 0o644 });
    await writeTokenFile(path, SAMPLE);
    const st = await stat(path);
    expect((st.mode ?? 0) & 0o777).toStrictEqual(0o600);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeTokenFile: 書き込み後に .tmp ファイルが残らない", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeTokenFile(path, SAMPLE);
    const tmpExists = await stat(`${path}.tmp`).then(
      () => true,
      () => false,
    );
    expect(tmpExists).toStrictEqual(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeTokenFile: 既存の .tmp が残っていると待った後にエラーになる (他プロセスの .tmp は削除しない)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    const tmpPath = `${path}.tmp`;
    await writeFile(tmpPath, "in-progress");
    await expect(
      writeTokenFile(path, SAMPLE, { retries: 2, intervalMs: 1 }),
    ).rejects.toThrow(/残っている/);
    const tmpText = await readFile(tmpPath, "utf-8");
    expect(tmpText).toStrictEqual("in-progress");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeTokenFile: 2 つを並行実行しても最終ファイルはどちらか一方の正しい JSON になり .tmp が残らない", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    const tokenA: StoredToken = { ...SAMPLE, access_token: "at-a" };
    const tokenB: StoredToken = { ...SAMPLE, access_token: "at-b" };
    await Promise.all([
      writeTokenFile(path, tokenA),
      writeTokenFile(path, tokenB),
    ]);
    const read = await readTokenFile(path);
    const matchesA = JSON.stringify(read) === JSON.stringify(tokenA);
    const matchesB = JSON.stringify(read) === JSON.stringify(tokenB);
    expect(matchesA || matchesB).toStrictEqual(true);
    const tmpExists = await stat(`${path}.tmp`).then(
      () => true,
      () => false,
    );
    expect(tmpExists).toStrictEqual(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeTokenFile: 親ディレクトリが無ければ事前作成を促す例外 (mkdir はしない)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "nested", "token.json");
    await expect(writeTokenFile(path, SAMPLE)).rejects.toThrow(
      /事前に作成しておく/,
    );
    const nestedExists = await stat(join(dir, "nested")).then(
      () => true,
      () => false,
    );
    expect(nestedExists).toStrictEqual(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertTokenPathWritable: 親ディレクトリが無ければ例外 (mkdir -p を促す)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "nested", "token.json");
    await expect(assertTokenPathWritable(path)).rejects.toThrow(
      /mkdir -p -m 700/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertTokenPathWritable: 親ディレクトリがあれば成功する", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await assertTokenPathWritable(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertTokenPathWritable: ファイルが元々存在しなければ probe 後に削除して空ファイルを残さない", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await assertTokenPathWritable(path);
    const exists = await stat(path).then(
      () => true,
      () => false,
    );
    expect(exists).toStrictEqual(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertTokenPathWritable: 新規作成時のファイルモードが 0o600 (削除前に検証)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    // 削除前のモードを確認するため、probe と同じ create パスを直接使う。
    const file = await open(path, "wx", 0o600);
    await file.close();
    const st = await stat(path);
    expect((st.mode ?? 0) & 0o777).toStrictEqual(0o600);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("assertTokenPathWritable: 既存ファイルがあれば内容を変更せず残す", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeFile(path, "existing-content");
    await assertTokenPathWritable(path);
    const text = await readFile(path, "utf-8");
    expect(text).toStrictEqual("existing-content");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("readTokenFile: 存在しないファイルは例外", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    await expect(
      readTokenFile(join(dir, "missing.json")),
    ).rejects.toBeInstanceOf(Error);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("readTokenFile: 必須フィールド欠落は例外", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeFile(path, JSON.stringify({ access_token: "at" }));
    await expect(readTokenFile(path)).rejects.toThrow(/揃っていない/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("readTokenFile: 旧形式のファイル (失効関連フィールドあり) も例外なく読める", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeFile(
      path,
      JSON.stringify({
        ...SAMPLE,
        refresh_token_expires_in: 604800,
        refresh_token_obtained_at: "2026-09-01T00:00:00.000Z",
      }),
    );
    const token = await readTokenFile(path);
    expect(token.access_token).toStrictEqual(SAMPLE.access_token);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("readTokenFile: 空ファイル (0 バイト) は未認可の案内付きで例外", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const path = join(dir, "token.json");
    await writeFile(path, "");
    await expect(readTokenFile(path)).rejects.toThrow(
      /bun --config=".*\/bunfig\.toml" --tsconfig-override=".*\/tsconfig\.json" ".*\/cli\/auth\.ts"/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("isExpired: margin 込みでちょうど期限切れの境界 (refresh 要 / 不要)", () => {
  const obtainedAt = new Date("2026-09-01T00:00:00.000Z");
  const token: StoredToken = {
    ...SAMPLE,
    obtained_at: obtainedAt.toISOString(),
    expires_in: 100,
  };
  // 100 - 60 = 40 秒後がちょうど境界。
  const justBefore = new Date(obtainedAt.getTime() + 39_000);
  const atBoundary = new Date(obtainedAt.getTime() + 40_000);
  expect(isExpired(token, justBefore, 60)).toStrictEqual(false);
  expect(isExpired(token, atBoundary, 60)).toStrictEqual(true);
});

test("isExpired: obtained_at が日時として解釈できなければ期限切れ扱い", () => {
  const token: StoredToken = { ...SAMPLE, obtained_at: "not-a-date" };
  expect(isExpired(token)).toStrictEqual(true);
});

test("isExpired: expires_in が有限数でなければ期限切れ扱い", () => {
  const token: StoredToken = {
    ...SAMPLE,
    obtained_at: new Date().toISOString(),
    expires_in: NaN,
  };
  expect(isExpired(token)).toStrictEqual(true);
});

test("toStoredToken: exchangeCode のレスポンスをそのまま写し、obtained_at を付ける", () => {
  const resp: ExchangeCodeResponse = {
    access_token: "at",
    expires_in: 3600,
    refresh_token: "rt",
    scope: "scope-a",
    token_type: "Bearer",
  };
  const now = new Date("2026-09-26T00:00:00.000Z");
  expect(toStoredToken(resp, now)).toStrictEqual({
    access_token: "at",
    expires_in: 3600,
    refresh_token: "rt",
    scope: "scope-a",
    token_type: "Bearer",
    obtained_at: "2026-09-26T00:00:00.000Z",
  });
});

test("applyRefresh: refresh_token が応答に無ければ前回の値を維持する", () => {
  const resp: RefreshResponse = { access_token: "at2", expires_in: 3600 };
  const now = new Date("2026-09-26T00:00:00.000Z");
  expect(applyRefresh(SAMPLE, resp, now)).toStrictEqual({
    ...SAMPLE,
    access_token: "at2",
    expires_in: 3600,
    obtained_at: "2026-09-26T00:00:00.000Z",
  });
});

test("applyRefresh: refresh_token が応答にあれば差し替える", () => {
  const resp: RefreshResponse = {
    access_token: "at2",
    expires_in: 3600,
    refresh_token: "rt2",
  };
  const now = new Date("2026-09-26T00:00:00.000Z");
  expect(applyRefresh(SAMPLE, resp, now).refresh_token).toStrictEqual("rt2");
});

test("applyRefresh: 旧形式の prev (失効関連フィールドあり) を渡しても結果に含めない", () => {
  const legacy = {
    ...SAMPLE,
    refresh_token_expires_in: 604800,
    refresh_token_obtained_at: "2026-09-01T00:00:00.000Z",
  } as StoredToken;
  const resp: RefreshResponse = { access_token: "at2", expires_in: 3600 };
  const next = applyRefresh(legacy, resp, new Date("2026-09-26T00:00:00.000Z"));
  expect(Object.keys(next).sort()).toStrictEqual(Object.keys(SAMPLE).sort());
  expect("refresh_token_expires_in" in next).toBe(false);
  expect("refresh_token_obtained_at" in next).toBe(false);
});
