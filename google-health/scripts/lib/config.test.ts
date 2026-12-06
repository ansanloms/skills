import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import {
  clientPath,
  defaultTokenPath,
  loadAuthUrlConfig,
  loadTokenConfig,
  stateDir,
} from "./config.ts";

const VARS = [
  "GOOGLE_HEALTH_CLIENT_ID",
  "GOOGLE_HEALTH_CLIENT_SECRET",
  "GOOGLE_HEALTH_TOKEN_PATH",
  "XDG_STATE_HOME",
] as const;

/** 対象の環境変数を退避し、テスト後に元へ戻す。 */
function withEnv(
  vars: Partial<Record<(typeof VARS)[number], string>>,
  fn: () => void,
): void {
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
    fn();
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

after(() => {
  for (const dir of tmpDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** XDG_STATE_HOME 用の一時ディレクトリを作り、client ファイルを置く (body が無ければ置かない)。 */
function makeStateHome(body?: string): string {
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

test("stateDir: XDG_STATE_HOME が絶対パスならその下の google-health", () => {
  withEnv({ XDG_STATE_HOME: "/tmp/xdg" }, () => {
    assert.equal(stateDir(), "/tmp/xdg/google-health");
    assert.equal(
      clientPath(),
      "/tmp/xdg/google-health/client_credentials.json",
    );
    assert.equal(defaultTokenPath(), "/tmp/xdg/google-health/token.json");
  });
});

test("stateDir: XDG_STATE_HOME が未設定なら HOME 配下", () => {
  withEnv({}, () => {
    assert.equal(
      stateDir(),
      join(homedir(), ".local", "state", "google-health"),
    );
  });
});

test("stateDir: XDG_STATE_HOME が相対パスなら無視して HOME 配下", () => {
  withEnv({ XDG_STATE_HOME: "relative/dir" }, () => {
    assert.equal(
      stateDir(),
      join(homedir(), ".local", "state", "google-health"),
    );
  });
});

test("loadAuthUrlConfig: client ファイルが無ければ auth-setup を含む例外", () => {
  withEnv({ XDG_STATE_HOME: makeStateHome() }, () => {
    assert.throws(() => loadAuthUrlConfig(), /auth-setup/);
  });
});

test("loadAuthUrlConfig: client ファイルから読める (redirectUri は既定 port から組み立て)", () => {
  withEnv({ XDG_STATE_HOME: makeStateHome(CLIENT_JSON) }, () => {
    const config = loadAuthUrlConfig();
    assert.deepEqual(config.clientId, "cid");
    assert.deepEqual(config.redirectUri, "http://localhost:8765");
  });
});

test("loadAuthUrlConfig: port を渡すと redirectUri がその port になる", () => {
  withEnv({ XDG_STATE_HOME: makeStateHome(CLIENT_JSON) }, () => {
    const config = loadAuthUrlConfig(9999);
    assert.deepEqual(config.redirectUri, "http://localhost:9999");
  });
});

test("loadTokenConfig: client ファイルが無ければ auth-setup を含む例外", () => {
  withEnv({ XDG_STATE_HOME: makeStateHome() }, () => {
    assert.throws(() => loadTokenConfig(), /auth-setup/);
  });
});

test("loadTokenConfig: GOOGLE_HEALTH_TOKEN_PATH 未設定なら <stateDir>/token.json", () => {
  const xdg = makeStateHome(CLIENT_JSON);
  withEnv({ XDG_STATE_HOME: xdg }, () => {
    const config = loadTokenConfig();
    assert.deepEqual(
      config.tokenPath,
      join(xdg, "google-health", "token.json"),
    );
  });
});

test("loadTokenConfig: GOOGLE_HEALTH_TOKEN_PATH を設定するとその値になる", () => {
  withEnv(
    {
      XDG_STATE_HOME: makeStateHome(CLIENT_JSON),
      GOOGLE_HEALTH_TOKEN_PATH: "/tmp/t.json",
    },
    () => {
      assert.deepEqual(loadTokenConfig().tokenPath, "/tmp/t.json");
    },
  );
});

test("loadTokenConfig: GOOGLE_HEALTH_TOKEN_PATH が空なら既定に戻る", () => {
  const xdg = makeStateHome(CLIENT_JSON);
  withEnv({ XDG_STATE_HOME: xdg, GOOGLE_HEALTH_TOKEN_PATH: "" }, () => {
    assert.deepEqual(
      loadTokenConfig().tokenPath,
      join(xdg, "google-health", "token.json"),
    );
  });
});

test("loadTokenConfig: client ファイルから読める (redirectUri は既定 port から組み立て)", () => {
  withEnv({ XDG_STATE_HOME: makeStateHome(CLIENT_JSON) }, () => {
    const config = loadTokenConfig();
    assert.deepEqual(config.clientId, "cid");
    assert.deepEqual(config.clientSecret, "secret");
    assert.deepEqual(config.redirectUri, "http://localhost:8765");
  });
});

test("loadTokenConfig: port を渡すと redirectUri がその port になる", () => {
  withEnv({ XDG_STATE_HOME: makeStateHome(CLIENT_JSON) }, () => {
    const config = loadTokenConfig(9999);
    assert.deepEqual(config.redirectUri, "http://localhost:9999");
  });
});

test("loadTokenConfig: 旧環境変数を設定しても client ファイルの値が使われる", () => {
  withEnv(
    {
      XDG_STATE_HOME: makeStateHome(CLIENT_JSON),
      GOOGLE_HEALTH_CLIENT_ID: "old-id",
      GOOGLE_HEALTH_CLIENT_SECRET: "old-secret",
    },
    () => {
      const config = loadTokenConfig();
      assert.deepEqual(config.clientId, "cid");
      assert.deepEqual(config.clientSecret, "secret");
      assert.deepEqual(loadAuthUrlConfig().clientId, "cid");
    },
  );
});
