import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCRIPTS_DIR = resolve(import.meta.dirname, "..");

/** 空の設定ディレクトリを cwd にして `cli/<name>.ts` を実行する。 */
async function runCli(
  name: string,
  args: string[],
  env: Record<string, string> = {},
) {
  const dir = await mkdtemp(join(tmpdir(), "gh-"));
  try {
    const result = Bun.spawnSync(
      [process.execPath, `--cwd=${SCRIPTS_DIR}`, `cli/${name}.ts`, ...args],
      { cwd: dir, env: { HOME: dir, XDG_CONFIG_HOME: dir, ...env } },
    );
    return {
      exitCode: result.exitCode,
      stdout: result.stdout.toString(),
      stderr: result.stderr.toString(),
      configCreated: existsSync(join(dir, "google-health")),
      created: [dir, SCRIPTS_DIR].some((d) =>
        existsSync(join(d, "rel-token.json")),
      ),
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test.each(["client.json", "./client.json", "../client.json", "package.json"])(
  "auth-setup: 相対パス %s は usage エラーで何も書かない",
  async (path) => {
    expect(
      await runCli("auth-setup", ["--oauth-client-file", path]),
    ).toStrictEqual({
      exitCode: 1,
      stdout: "",
      stderr: `--oauth-client-file は絶対パスで指定する (相対パスは scripts ディレクトリ基準で解決されるため): ${path}\nusage: auth-setup --oauth-client-file <絶対パス>\n`,
      configCreated: false,
      created: false,
    });
  },
);

test.each([
  ["create", ["steps"], "--body は必須 ('-' で標準入力から読む)"],
  ["update", ["users/me/x"], "--body は必須 ('-' で標準入力から読む)"],
  ["daily-rollup", ["steps"], "--from と --to は必須"],
  ["rollup", ["steps"], "--from・--to・--window は必須"],
  [
    "datapoints",
    ["unknown"],
    "表に無い dataType (unknown) は --filter (AIP-160) を指定する",
  ],
  [
    "datapoints",
    ["steps", "--filter=x", "--from=a"],
    "--filter と --from/--to は同時に指定できない",
  ],
  ["datapoints", ["steps"], "--from と --to は必須 (--filter 指定時は不要)"],
])("%s %j: 理由と usage 行の両方を出す", async (name, args, message) => {
  const result = await runCli(name, args);
  expect(result.exitCode).toStrictEqual(1);
  expect(result.stdout).toStrictEqual("");
  const lines = result.stderr.trimEnd().split("\n");
  expect(lines).toHaveLength(2);
  expect(lines[0]).toStrictEqual(message);
  expect(lines[1]).toStartWith(`usage: ${name} <`);
});

// client ファイルを置かないので、検査が外れても外部へは接続しない。
test.each([
  ["auth-setup", ["--oauth-client-file", join(SCRIPTS_DIR, "package.json")]],
  ["auth-url", []],
  ["token", ["code"]],
  ["get", ["users/me/x"]],
])(
  "%s: 相対パスの GOOGLE_HEALTH_TOKEN_PATH は何も作らずに止まる",
  async (name, args) => {
    expect(
      await runCli(name, args, { GOOGLE_HEALTH_TOKEN_PATH: "rel-token.json" }),
    ).toStrictEqual({
      exitCode: 1,
      stdout: "",
      stderr:
        "GOOGLE_HEALTH_TOKEN_PATH は絶対パスで設定する (相対パスは scripts ディレクトリ基準で解決されるため): rel-token.json\n",
      configCreated: false,
      created: false,
    });
  },
);

test.each(["", "/nonexistent/token.json"])(
  "auth-url: GOOGLE_HEALTH_TOKEN_PATH が %j なら置き場所の検査を通る",
  async (tokenPath) => {
    const result = await runCli("auth-url", [], {
      GOOGLE_HEALTH_TOKEN_PATH: tokenPath,
    });
    expect(result.stderr).toStartWith("OAuth client が未設定");
  },
);
