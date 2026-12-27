import { afterAll, expect, test } from "bun:test";
import { chmod, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scripts = join(import.meta.dir, "..");

const dir = await mkdtemp(join(tmpdir(), "mw-file-"));
const locked = join(dir, "locked.html");
await Bun.write(locked, "x");
await chmod(locked, 0o000);
// root では権限が無くても読める。
const readable = await Bun.file(locked)
  .text()
  .then(
    () => true,
    () => false,
  );

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

function run(file: string) {
  const p = Bun.spawnSync([
    process.execPath,
    `--cwd=${scripts}`,
    "cli/fetch-index.ts",
    `--file=${file}`,
  ]);
  return {
    code: p.exitCode,
    stdout: p.stdout.toString(),
    stderr: p.stderr.toString(),
  };
}

test("fetch-index --file: 相対パスは実在しても usage エラー", () => {
  const r = run("testdata/aoyama-kad.utf8.html");
  expect(r.code).toBe(1);
  expect(r.stdout).toBe("");
  expect(r.stderr).toStartWith(
    "--file は絶対パスで指定する (cwd が scripts になるため): testdata/aoyama-kad.utf8.html\nusage: fetch-index ",
  );
});

function expectUnreadable(file: string, code: string) {
  const r = run(file);
  expect(r.code).toBe(1);
  expect(r.stdout).toBe("");
  expect(r.stderr).toBe(`--file が読めない (${code}): ${file}\n`);
}

test("fetch-index --file: 存在しないファイルは 1 行のエラー", () => {
  expectUnreadable(join(scripts, "testdata", "nope.html"), "ENOENT");
});

test("fetch-index --file: ディレクトリは 1 行のエラー", () => {
  expectUnreadable(dir, "EISDIR");
});

test.skipIf(readable)("fetch-index --file: 権限が無いと 1 行のエラー", () => {
  expectUnreadable(locked, "EACCES");
});
