import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import {
  clientPath,
  defaultTokenPath,
  loadAuthUrlConfig,
  loadTokenConfig,
  configDir,
} from "./config.ts";

const VARS = [
  "GOOGLE_HEALTH_CLIENT_ID",
  "GOOGLE_HEALTH_CLIENT_SECRET",
  "GOOGLE_HEALTH_TOKEN_PATH",
  "XDG_CONFIG_HOME",
  "XDG_STATE_HOME",
] as const;

/** 対象の環境変数を退避し、テスト後に元へ戻す。 */
async function withEnv(
  vars: Partial<Record<(typeof VARS)[number], string>>,
  fn: () => void | Promise<void>,
): Promise<void> {
  const saved = new Map<string, string | undefined>();
  for (const name of VARS) {
    saved.set(name, process.env[name]);
  }
  try {
    for (const name of VARS) {
      delete process.env[name];
    }
    for (const [name, value] of Object.entries(vars)) {
      if (value !== undefined) {
        process.env[name] = value;
      }
    }
    await fn();
  } finally {
    for (const name of VARS) {
      const v = saved.get(name);
      if (v === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = v;
      }
    }
  }
}

const tmpDirs: string[] = [];

afterAll(() => {
  for (const dir of tmpDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** XDG_CONFIG_HOME 用の一時ディレクトリを作り、client ファイルを置く (body が無ければ置かない)。 */
function makeConfigHome(body?: string): string {
  const xdg = mkdtempSync(join(tmpdir(), "gh-config-"));
  tmpDirs.push(xdg);
  if (body !== undefined) {
    mkdirSync(join(xdg, "google-health"));
    writeFileSync(join(xdg, "google-health", "client_credentials.json"), body);
  }
  return xdg;
}

const CLIENT_JSON = JSON.stringify({
  installed: { client_id: "cid", client_secret: "secret" },
});

test("configDir: XDG_CONFIG_HOME が絶対パスならその下の google-health", async () => {
  await withEnv({ XDG_CONFIG_HOME: "/tmp/xdg" }, () => {
    expect(configDir()).toBe("/tmp/xdg/google-health");
    expect(clientPath()).toBe("/tmp/xdg/google-health/client_credentials.json");
    expect(defaultTokenPath()).toBe("/tmp/xdg/google-health/token.json");
  });
});

test("configDir: XDG_CONFIG_HOME が未設定なら HOME 配下", async () => {
  await withEnv({}, () => {
    expect(configDir()).toBe(join(homedir(), ".config", "google-health"));
  });
});

test("configDir: XDG_CONFIG_HOME が相対パスなら無視して HOME 配下", async () => {
  await withEnv({ XDG_CONFIG_HOME: "relative/dir" }, () => {
    expect(configDir()).toBe(join(homedir(), ".config", "google-health"));
  });
});

test("clientPath: XDG_STATE_HOME を設定しても置き場所に影響しない", async () => {
  const stateHome = mkdtempSync(join(tmpdir(), "gh-state-"));
  tmpDirs.push(stateHome);
  await withEnv({ XDG_STATE_HOME: stateHome }, () => {
    expect(clientPath()).toBe(
      join(homedir(), ".config", "google-health", "client_credentials.json"),
    );
  });
});

test("loadAuthUrlConfig: client ファイルが無ければ auth-setup を含む例外", async () => {
  await withEnv({ XDG_CONFIG_HOME: makeConfigHome() }, async () => {
    await expect(loadAuthUrlConfig()).rejects.toThrow(/auth-setup/);
  });
});

test("loadAuthUrlConfig: client ファイルから読める (redirectUri は既定 port から組み立て)", async () => {
  await withEnv({ XDG_CONFIG_HOME: makeConfigHome(CLIENT_JSON) }, async () => {
    const config = await loadAuthUrlConfig();
    expect(config.clientId).toStrictEqual("cid");
    expect(config.redirectUri).toStrictEqual("http://localhost:8765");
  });
});

test("loadAuthUrlConfig: port を渡すと redirectUri がその port になる", async () => {
  await withEnv({ XDG_CONFIG_HOME: makeConfigHome(CLIENT_JSON) }, async () => {
    const config = await loadAuthUrlConfig(9999);
    expect(config.redirectUri).toStrictEqual("http://localhost:9999");
  });
});

test("loadTokenConfig: client ファイルが無ければ auth-setup を含む例外", async () => {
  await withEnv({ XDG_CONFIG_HOME: makeConfigHome() }, async () => {
    await expect(loadTokenConfig()).rejects.toThrow(/auth-setup/);
  });
});

test("loadTokenConfig: GOOGLE_HEALTH_TOKEN_PATH 未設定なら <configDir>/token.json", async () => {
  const xdg = makeConfigHome(CLIENT_JSON);
  await withEnv({ XDG_CONFIG_HOME: xdg }, async () => {
    const config = await loadTokenConfig();
    expect(config.tokenPath).toStrictEqual(
      join(xdg, "google-health", "token.json"),
    );
  });
});

test("loadTokenConfig: GOOGLE_HEALTH_TOKEN_PATH を設定するとその値になる", async () => {
  await withEnv(
    {
      XDG_CONFIG_HOME: makeConfigHome(CLIENT_JSON),
      GOOGLE_HEALTH_TOKEN_PATH: "/tmp/t.json",
    },
    async () => {
      expect((await loadTokenConfig()).tokenPath).toStrictEqual("/tmp/t.json");
    },
  );
});

test("loadTokenConfig: GOOGLE_HEALTH_TOKEN_PATH が空なら既定に戻る", async () => {
  const xdg = makeConfigHome(CLIENT_JSON);
  await withEnv(
    { XDG_CONFIG_HOME: xdg, GOOGLE_HEALTH_TOKEN_PATH: "" },
    async () => {
      expect((await loadTokenConfig()).tokenPath).toStrictEqual(
        join(xdg, "google-health", "token.json"),
      );
    },
  );
});

test("loadTokenConfig: client ファイルから読める (redirectUri は既定 port から組み立て)", async () => {
  await withEnv({ XDG_CONFIG_HOME: makeConfigHome(CLIENT_JSON) }, async () => {
    const config = await loadTokenConfig();
    expect(config.clientId).toStrictEqual("cid");
    expect(config.clientSecret).toStrictEqual("secret");
    expect(config.redirectUri).toStrictEqual("http://localhost:8765");
  });
});

test("loadTokenConfig: port を渡すと redirectUri がその port になる", async () => {
  await withEnv({ XDG_CONFIG_HOME: makeConfigHome(CLIENT_JSON) }, async () => {
    const config = await loadTokenConfig(9999);
    expect(config.redirectUri).toStrictEqual("http://localhost:9999");
  });
});

test("loadTokenConfig: 旧環境変数を設定しても client ファイルの値が使われる", async () => {
  await withEnv(
    {
      XDG_CONFIG_HOME: makeConfigHome(CLIENT_JSON),
      GOOGLE_HEALTH_CLIENT_ID: "old-id",
      GOOGLE_HEALTH_CLIENT_SECRET: "old-secret",
    },
    async () => {
      const config = await loadTokenConfig();
      expect(config.clientId).toStrictEqual("cid");
      expect(config.clientSecret).toStrictEqual("secret");
      expect((await loadAuthUrlConfig()).clientId).toStrictEqual("cid");
    },
  );
});
