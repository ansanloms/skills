import { expect, test } from "bun:test";
import {
  buildAuthUrl,
  DEFAULT_SCOPES,
  exchangeCode,
  generateState,
  refreshToken,
} from "./oauth.ts";

test("buildAuthUrl: client_id・redirect_uri・response_type・access_type・prompt・scope・state を含む", () => {
  const url = new URL(
    buildAuthUrl({
      clientId: "cid",
      redirectUri: "https://www.google.com",
      scopes: DEFAULT_SCOPES,
      state: "state-value",
    }),
  );
  expect(url.origin + url.pathname).toStrictEqual(
    "https://accounts.google.com/o/oauth2/v2/auth",
  );
  expect(url.searchParams.get("client_id")).toStrictEqual("cid");
  expect(url.searchParams.get("redirect_uri")).toStrictEqual(
    "https://www.google.com",
  );
  expect(url.searchParams.get("response_type")).toStrictEqual("code");
  expect(url.searchParams.get("access_type")).toStrictEqual("offline");
  expect(url.searchParams.get("prompt")).toStrictEqual("consent");
  expect(url.searchParams.get("scope")).toStrictEqual(DEFAULT_SCOPES.join(" "));
  expect(url.searchParams.get("state")).toStrictEqual("state-value");
});

test("DEFAULT_SCOPES: 既定スコープは 4 系統 × readonly/writeonly の 8 つ", () => {
  expect(DEFAULT_SCOPES.length).toStrictEqual(8);
});

test("generateState: 64 文字の hex 文字列で、呼ぶたびに異なる値になる", () => {
  const a = generateState();
  const b = generateState();
  expect(/^[0-9a-f]{64}$/.test(a)).toStrictEqual(true);
  expect(/^[0-9a-f]{64}$/.test(b)).toStrictEqual(true);
  expect(a === b).toStrictEqual(false);
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

test("exchangeCode: 正常系は access_token 等の全フィールドを返す", async () => {
  const fetchFn = (_url: string | URL | Request, init?: RequestInit) => {
    const body = new URLSearchParams(init?.body as string);
    expect(body.get("grant_type")).toStrictEqual("authorization_code");
    expect(body.get("client_id")).toStrictEqual("cid");
    expect(body.get("client_secret")).toStrictEqual("secret");
    expect(body.get("redirect_uri")).toStrictEqual("https://www.google.com");
    expect(body.get("code")).toStrictEqual("auth-code");
    return Promise.resolve(
      jsonResponse({
        access_token: "at",
        expires_in: 3600,
        refresh_token: "rt",
        scope: "scope-a",
        token_type: "Bearer",
      }),
    );
  };
  const token = await exchangeCode(
    {
      clientId: "cid",
      clientSecret: "secret",
      redirectUri: "https://www.google.com",
      code: "auth-code",
    },
    fetchFn as unknown as typeof fetch,
  );
  expect(token).toStrictEqual({
    access_token: "at",
    expires_in: 3600,
    refresh_token: "rt",
    scope: "scope-a",
    token_type: "Bearer",
  });
});

test("exchangeCode: レスポンスに余分なキーがあっても返り値に含めない", async () => {
  const fetchFn = () =>
    Promise.resolve(
      jsonResponse({
        access_token: "at",
        expires_in: 3600,
        refresh_token: "rt",
        refresh_token_expires_in: 604800,
        scope: "scope-a",
        token_type: "Bearer",
      }),
    );
  const token = await exchangeCode(
    {
      clientId: "cid",
      clientSecret: "secret",
      redirectUri: "https://www.google.com",
      code: "auth-code",
    },
    fetchFn as unknown as typeof fetch,
  );
  expect(token).toStrictEqual({
    access_token: "at",
    expires_in: 3600,
    refresh_token: "rt",
    scope: "scope-a",
    token_type: "Bearer",
  });
});

test("exchangeCode: 非 2xx は HTTP ステータスとボディを含む例外", async () => {
  const fetchFn = () =>
    Promise.resolve(new Response("bad request body", { status: 400 }));
  await expect(
    exchangeCode(
      {
        clientId: "cid",
        clientSecret: "secret",
        redirectUri: "https://www.google.com",
        code: "auth-code",
      },
      fetchFn as unknown as typeof fetch,
    ),
  ).rejects.toThrow(/HTTP 400/);
});

test("exchangeCode: フィールド欠落は例外", async () => {
  const fetchFn = () => Promise.resolve(jsonResponse({ access_token: "at" }));
  await expect(
    exchangeCode(
      {
        clientId: "cid",
        clientSecret: "secret",
        redirectUri: "https://www.google.com",
        code: "auth-code",
      },
      fetchFn as unknown as typeof fetch,
    ),
  ).rejects.toThrow(/揃っていない/);
});

test("refreshToken: 正常系は grant_type=refresh_token で交換する (redirect_uri は送らない)", async () => {
  const fetchFn = (_url: string | URL | Request, init?: RequestInit) => {
    const body = new URLSearchParams(init?.body as string);
    expect(body.get("grant_type")).toStrictEqual("refresh_token");
    expect(body.get("client_id")).toStrictEqual("cid");
    expect(body.get("client_secret")).toStrictEqual("secret");
    expect(body.get("refresh_token")).toStrictEqual("rt-old");
    expect(body.get("redirect_uri")).toStrictEqual(null);
    return Promise.resolve(
      jsonResponse({
        access_token: "at2",
        expires_in: 3600,
        refresh_token: "rt2",
      }),
    );
  };
  const token = await refreshToken(
    {
      clientId: "cid",
      clientSecret: "secret",
      refreshToken: "rt-old",
    },
    fetchFn as unknown as typeof fetch,
  );
  expect(token.access_token).toStrictEqual("at2");
});

test("refreshToken: レスポンスに refresh_token が無ければ省略される", async () => {
  const fetchFn = () =>
    Promise.resolve(
      jsonResponse({
        access_token: "at2",
        expires_in: 3600,
        // refresh_token を含めない。
      }),
    );
  const token = await refreshToken(
    {
      clientId: "cid",
      clientSecret: "secret",
      refreshToken: "rt-old",
    },
    fetchFn as unknown as typeof fetch,
  );
  expect(token).toStrictEqual({
    access_token: "at2",
    expires_in: 3600,
    refresh_token: undefined,
  });
});

test("refreshToken: access_token・expires_in が欠けていれば例外", async () => {
  const fetchFn = () => Promise.resolve(jsonResponse({ expires_in: 100 }));
  await expect(
    refreshToken(
      {
        clientId: "cid",
        clientSecret: "secret",
        refreshToken: "rt-old",
      },
      fetchFn as unknown as typeof fetch,
    ),
  ).rejects.toThrow(/揃っていない/);
});

test("refreshToken: 非 2xx は HTTP ステータスとボディを含む例外", async () => {
  const fetchFn = () =>
    Promise.resolve(new Response("unauthorized", { status: 401 }));
  await expect(
    refreshToken(
      {
        clientId: "cid",
        clientSecret: "secret",
        refreshToken: "rt-old",
      },
      fetchFn as unknown as typeof fetch,
    ),
  ).rejects.toThrow(/HTTP 401/);
});
