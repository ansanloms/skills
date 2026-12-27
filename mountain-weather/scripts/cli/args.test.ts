import { expect, test } from "bun:test";
import { join } from "node:path";

/** process.exit する処理なので CLI を起動して確かめる。 */
function run(cli: string, args: string[]) {
  const p = Bun.spawnSync([
    process.execPath,
    `--cwd=${join(import.meta.dir, "..")}`,
    `cli/${cli}.ts`,
    ...args,
  ]);
  return {
    code: p.exitCode,
    stdout: p.stdout.toString(),
    stderr: p.stderr.toString(),
  };
}

// 値の検査が外れても外部へ取得しない引数だけを使う。
test.each([
  ["find-mountain", ["--name="], "name"],
  ["find-mountain", ["-n", ""], "name"],
  ["find-area", ["--municipality="], "municipality"],
  ["find-area", ["--municipality", ""], "municipality"],
  ["fetch-openmeteo", ["--lat="], "lat"],
  ["fetch-openmeteo", ["--lon", ""], "lon"],
])("parseCliArgs: %s %j の空文字は usage エラー", (cli, args, name) => {
  const r = run(cli, args);
  expect(r.code).toBe(1);
  expect(r.stdout).toBe("");
  expect(r.stderr).toStartWith(
    `--${name} に空文字は指定できない\nusage: ${cli} `,
  );
});
