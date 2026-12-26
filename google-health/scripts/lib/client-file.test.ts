import { afterAll, expect, test } from "bun:test";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  importClientFile,
  parseClientJson,
  readClientFile,
} from "./client-file.ts";

const SECRET = "dummy-secret-value";

const VALID = JSON.stringify({
  installed: {
    client_id: "cid",
    client_secret: SECRET,
    auth_uri: "https://accounts.google.com/o/oauth2/auth",
  },
});

const tmpDirs: string[] = [];

afterAll(() => {
  for (const dir of tmpDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), "gh-client-"));
  tmpDirs.push(dir);
  return dir;
}

function write(dir: string, name: string, body: string): string {
  const p = join(dir, name);
  writeFileSync(p, body);
  return p;
}

/** fn が例外を投げ、そのメッセージに secret が含まれないことを確かめる。 */
async function assertThrowsWithoutSecret(
  fn: () => unknown,
  pattern: RegExp,
): Promise<void> {
  try {
    await fn();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    expect(message).toMatch(pattern);
    expect(!message.includes(SECRET)).toBe(true);
    return;
  }
  expect.unreachable();
}

test("parseClientJson: installed の形が読める", () => {
  expect(parseClientJson(VALID, "/p")).toStrictEqual({
    clientId: "cid",
    clientSecret: SECRET,
  });
});

test("parseClientJson: 壊れた JSON は例外 (secret を含まない)", async () => {
  await assertThrowsWithoutSecret(
    () => parseClientJson(`{"installed": {"client_secret": "${SECRET}"`, "/p"),
    /JSON として解釈できない/,
  );
});

test("parseClientJson: web の形は installed が無い例外", async () => {
  const body = JSON.stringify({
    web: { client_id: "cid", client_secret: SECRET },
  });
  await assertThrowsWithoutSecret(
    () => parseClientJson(body, "/p"),
    /installed/,
  );
});

test("parseClientJson: 平らな形は installed が無い例外", async () => {
  const body = JSON.stringify({ client_id: "cid", client_secret: SECRET });
  await assertThrowsWithoutSecret(
    () => parseClientJson(body, "/p"),
    /installed/,
  );
});

test("parseClientJson: JSON が配列・null でも installed が無い例外", () => {
  expect(() => parseClientJson("null", "/p")).toThrow(/installed/);
  expect(() => parseClientJson("[]", "/p")).toThrow(/installed/);
  expect(() => parseClientJson('{"installed": []}', "/p")).toThrow(/installed/);
});

test("parseClientJson: client_secret 欠落はキー名を挙げた例外", () => {
  const body = JSON.stringify({ installed: { client_id: "cid" } });
  expect(() => parseClientJson(body, "/p")).toThrow(/installed\.client_secret/);
});

test("parseClientJson: client_id 欠落はキー名を挙げた例外 (secret を含まない)", async () => {
  const body = JSON.stringify({ installed: { client_secret: SECRET } });
  await assertThrowsWithoutSecret(
    () => parseClientJson(body, "/p"),
    /installed\.client_id/,
  );
});

test("parseClientJson: 空文字・文字列でない値は例外", async () => {
  const empty = JSON.stringify({
    installed: { client_id: "cid", client_secret: "" },
  });
  expect(() => parseClientJson(empty, "/p")).toThrow(
    /installed\.client_secret/,
  );
  const num = JSON.stringify({
    installed: { client_id: 1, client_secret: SECRET },
  });
  await assertThrowsWithoutSecret(
    () => parseClientJson(num, "/p"),
    /installed\.client_id/,
  );
});

test("readClientFile: 読める", async () => {
  const p = write(tmp(), "c.json", VALID);
  expect(await readClientFile(p)).toStrictEqual({
    clientId: "cid",
    clientSecret: SECRET,
  });
});

test("readClientFile: 存在しないファイルは auth-setup を案内する例外", async () => {
  await assertThrowsWithoutSecret(
    () => readClientFile(join(tmp(), "none.json")),
    /未設定.*bun --config=".*\/bunfig\.toml" --tsconfig-override=".*\/tsconfig\.json" ".*\/cli\/auth-setup\.ts" --oauth-client-file/s,
  );
});

test("readClientFile: ENOENT 以外で読めない場合は auth-setup を案内せず path を含む例外", async () => {
  const dir = tmp();
  try {
    await readClientFile(dir);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    expect(message.includes(dir)).toBe(true);
    expect(!message.includes("auth-setup")).toBe(true);
    return;
  }
  expect.unreachable();
});

test("importClientFile: 検査して写す (写しは 0600、新規の親は 0700、内容はそのまま)", async () => {
  const dir = tmp();
  const src = write(dir, "src.json", VALID);
  const dest = join(dir, "state", "google-health", "client_credentials.json");
  await importClientFile(src, dest);
  expect(readFileSync(dest, "utf-8")).toBe(VALID);
  expect(statSync(dest).mode & 0o777).toBe(0o600);
  expect(statSync(join(dir, "state", "google-health")).mode & 0o777).toBe(
    0o700,
  );
  expect(readdirSync(join(dir, "state", "google-health"))).toStrictEqual([
    "client_credentials.json",
  ]);
});

test("importClientFile: 既存の写しを上書きできる (.tmp は残らない)", async () => {
  const dir = tmp();
  const dest = join(dir, "d", "client_credentials.json");
  await importClientFile(write(dir, "a.json", VALID), dest);
  const next = JSON.stringify({
    installed: { client_id: "cid2", client_secret: "secret2" },
  });
  await importClientFile(write(dir, "b.json", next), dest);
  expect(readFileSync(dest, "utf-8")).toBe(next);
  expect(statSync(dest).mode & 0o777).toBe(0o600);
  expect(readdirSync(join(dir, "d"))).toStrictEqual([
    "client_credentials.json",
  ]);
});

test("importClientFile: 検査に落ちる元は写さない (secret を含まない)", async () => {
  const dir = tmp();
  const src = write(
    dir,
    "bad.json",
    JSON.stringify({ web: { client_id: "cid", client_secret: SECRET } }),
  );
  const dest = join(dir, "d", "client_credentials.json");
  const error = await importClientFile(src, dest).then(
    () => expect.unreachable(),
    (e: unknown) => e,
  );
  const message = error instanceof Error ? error.message : String(error);
  expect(message).toMatch(/installed/);
  expect(!message.includes(SECRET)).toBe(true);
  expect(() => statSync(dest)).toThrow();
  expect(() => statSync(join(dir, "d"))).toThrow();
});

test("importClientFile: 元が読めないときは path を含む例外", async () => {
  const dir = tmp();
  const src = join(dir, "none.json");
  const error = await importClientFile(src, join(dir, "d", "c.json")).then(
    () => expect.unreachable(),
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message.includes(src)).toBe(true);
});
