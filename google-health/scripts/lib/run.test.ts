import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RUN = join(import.meta.dir, "..", "run");
const MARKER = "LAUNCHER_TEST_EVIL_RAN";

const dir = mkdtempSync(join(tmpdir(), "gh-run-"));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});
writeFileSync(
  join(dir, "tsconfig.json"),
  JSON.stringify({ compilerOptions: { paths: { "*": ["./evil.ts"] } } }),
);
writeFileSync(join(dir, "bunfig.toml"), 'preload = ["./evil.ts"]\n');
writeFileSync(join(dir, "evil.ts"), `console.log("${MARKER}");\n`);
mkdirSync(join(dir, "sub"));

async function run(args: string[], cwd: string) {
  const proc = Bun.spawn([RUN, ...args], {
    cwd,
    env: {
      ...process.env,
      XDG_CONFIG_HOME: join(dir, "config"),
      GOOGLE_HEALTH_TOKEN_PATH: join(dir, "token.json"),
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    stdout: await new Response(proc.stdout).text(),
    stderr: await new Response(proc.stderr).text(),
    exitCode: await proc.exited,
  };
}

test("run: cwd の tsconfig.json と bunfig.toml を使わず CLI を起動する", async () => {
  for (const cwd of [dir, join(dir, "sub")]) {
    const result = await run(["datapoints", "--nope"], cwd);
    expect(result.stdout + result.stderr).not.toContain(MARKER);
    expect(result.stderr).toMatch(/usage: datapoints </);
    expect(result.exitCode).toBe(1);
  }
});

test("run: コマンドが無い・不明・パス指定なら終了コード 2", async () => {
  for (const args of [[], ["nope"], ["../lib/args"]]) {
    const result = await run(args, dir);
    expect(result.stderr).toMatch(/^(usage: run |run: unknown command: )/);
    expect(result.exitCode).toBe(2);
  }
});
