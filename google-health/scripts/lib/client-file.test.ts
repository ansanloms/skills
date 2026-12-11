import { after, test } from "node:test";
import assert from "node:assert/strict";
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

after(() => {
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
function assertThrowsWithoutSecret(fn: () => unknown, pattern: RegExp): void {
  assert.throws(fn, (e: unknown) => {
    const message = e instanceof Error ? e.message : String(e);
    assert.match(message, pattern);
    assert.ok(!message.includes(SECRET));
    return true;
  });
}

test("parseClientJson: installed の形が読める", () => {
  assert.deepEqual(parseClientJson(VALID, "/p"), {
    clientId: "cid",
    clientSecret: SECRET,
  });
});

test("parseClientJson: 壊れた JSON は例外 (secret を含まない)", () => {
  assertThrowsWithoutSecret(
    () => parseClientJson(`{"installed": {"client_secret": "${SECRET}"`, "/p"),
    /JSON として解釈できない/,
  );
});

test("parseClientJson: web の形は installed が無い例外", () => {
  const body = JSON.stringify({
    web: { client_id: "cid", client_secret: SECRET },
  });
  assertThrowsWithoutSecret(() => parseClientJson(body, "/p"), /installed/);
});

test("parseClientJson: 平らな形は installed が無い例外", () => {
  const body = JSON.stringify({ client_id: "cid", client_secret: SECRET });
  assertThrowsWithoutSecret(() => parseClientJson(body, "/p"), /installed/);
});

test("parseClientJson: JSON が配列・null でも installed が無い例外", () => {
  assert.throws(() => parseClientJson("null", "/p"), /installed/);
  assert.throws(() => parseClientJson("[]", "/p"), /installed/);
  assert.throws(() => parseClientJson('{"installed": []}', "/p"), /installed/);
});

test("parseClientJson: client_secret 欠落はキー名を挙げた例外", () => {
  const body = JSON.stringify({ installed: { client_id: "cid" } });
  assert.throws(() => parseClientJson(body, "/p"), /installed\.client_secret/);
});

test("parseClientJson: client_id 欠落はキー名を挙げた例外 (secret を含まない)", () => {
  const body = JSON.stringify({ installed: { client_secret: SECRET } });
  assertThrowsWithoutSecret(
    () => parseClientJson(body, "/p"),
    /installed\.client_id/,
  );
});

test("parseClientJson: 空文字・文字列でない値は例外", () => {
  const empty = JSON.stringify({
    installed: { client_id: "cid", client_secret: "" },
  });
  assert.throws(() => parseClientJson(empty, "/p"), /installed\.client_secret/);
  const num = JSON.stringify({
    installed: { client_id: 1, client_secret: SECRET },
  });
  assertThrowsWithoutSecret(
    () => parseClientJson(num, "/p"),
    /installed\.client_id/,
  );
});

test("readClientFile: 読める", () => {
  const p = write(tmp(), "c.json", VALID);
  assert.deepEqual(readClientFile(p), {
    clientId: "cid",
    clientSecret: SECRET,
  });
});

test("readClientFile: 存在しないファイルは auth-setup を案内する例外", () => {
  assertThrowsWithoutSecret(
    () => readClientFile(join(tmp(), "none.json")),
    /未設定.*auth-setup\.ts" --oauth-client-file/s,
  );
});

test("readClientFile: ENOENT 以外で読めない場合は auth-setup を案内せず path を含む例外", () => {
  const dir = tmp();
  assert.throws(
    () => readClientFile(dir),
    (e: unknown) => {
      const message = e instanceof Error ? e.message : String(e);
      assert.ok(message.includes(dir));
      assert.ok(!message.includes("auth-setup"));
      return true;
    },
  );
});

test("importClientFile: 検査して写す (写しは 0600、新規の親は 0700、内容はそのまま)", async () => {
  const dir = tmp();
  const src = write(dir, "src.json", VALID);
  const dest = join(dir, "state", "google-health", "client_credentials.json");
  await importClientFile(src, dest);
  assert.equal(readFileSync(dest, "utf-8"), VALID);
  assert.equal(statSync(dest).mode & 0o777, 0o600);
  assert.equal(
    statSync(join(dir, "state", "google-health")).mode & 0o777,
    0o700,
  );
  assert.deepEqual(readdirSync(join(dir, "state", "google-health")), [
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
  assert.equal(readFileSync(dest, "utf-8"), next);
  assert.equal(statSync(dest).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(join(dir, "d")), ["client_credentials.json"]);
});

test("importClientFile: 検査に落ちる元は写さない (secret を含まない)", async () => {
  const dir = tmp();
  const src = write(
    dir,
    "bad.json",
    JSON.stringify({ web: { client_id: "cid", client_secret: SECRET } }),
  );
  const dest = join(dir, "d", "client_credentials.json");
  await assert.rejects(importClientFile(src, dest), (e: unknown) => {
    const message = e instanceof Error ? e.message : String(e);
    assert.match(message, /installed/);
    assert.ok(!message.includes(SECRET));
    return true;
  });
  assert.throws(() => statSync(dest));
  assert.throws(() => statSync(join(dir, "d")));
});

test("importClientFile: 元が読めないときは path を含む例外", async () => {
  const dir = tmp();
  const src = join(dir, "none.json");
  await assert.rejects(
    importClientFile(src, join(dir, "d", "c.json")),
    (e: unknown) => e instanceof Error && e.message.includes(src),
  );
});
