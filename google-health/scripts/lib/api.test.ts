import { expect, test } from "bun:test";
import { dataPointsUrl, getPaginated, HttpError, request } from "./api.ts";

/** Bun の `typeof fetch` は `preconnect` を要求するので、テストのモックはキャストして渡す。 */
function asFetch(
  fn: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
): typeof fetch {
  return fn as unknown as typeof fetch;
}

/** globalThis.fetch を差し替えて fn を実行し、実行後に元へ戻す。 */
async function withMockedFetch<T>(
  mockFn: typeof fetch,
  fn: () => Promise<T>,
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = mockFn;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test("getPaginated: nextPageToken を辿って全ページの配列を結合する", async () => {
  let calls = 0;
  const mockFn = asFetch((input) => {
    calls++;
    const u = new URL(input instanceof URL ? input : String(input));
    if (u.searchParams.get("pageToken") === null) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ dataPoints: [{ id: 1 }], nextPageToken: "p2" }),
          { status: 200 },
        ),
      );
    }
    expect(u.searchParams.get("pageToken")).toStrictEqual("p2");
    return Promise.resolve(
      new Response(
        JSON.stringify({ dataPoints: [{ id: 2 }], nextPageToken: "" }),
        { status: 200 },
      ),
    );
  });

  const items = await withMockedFetch(mockFn, () =>
    getPaginated("https://health.googleapis.com/v4/x", "token", "dataPoints"),
  );
  expect(items).toStrictEqual([{ id: 1 }, { id: 2 }]);
  expect(calls).toStrictEqual(2);
});

test("getPaginated: 呼び出し元が付けた pageSize クエリを全ページで維持する", async () => {
  let calls = 0;
  const mockFn = asFetch((input) => {
    calls++;
    const u = new URL(input instanceof URL ? input : String(input));
    expect(u.searchParams.get("pageSize")).toStrictEqual("10000");
    if (u.searchParams.get("pageToken") === null) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ dataPoints: [{ id: 1 }], nextPageToken: "p2" }),
          { status: 200 },
        ),
      );
    }
    expect(u.searchParams.get("pageToken")).toStrictEqual("p2");
    return Promise.resolve(
      new Response(
        JSON.stringify({ dataPoints: [{ id: 2 }], nextPageToken: "" }),
        { status: 200 },
      ),
    );
  });

  const items = await withMockedFetch(mockFn, () =>
    getPaginated(
      "https://health.googleapis.com/v4/x?pageSize=10000",
      "token",
      "dataPoints",
    ),
  );
  expect(items).toStrictEqual([{ id: 1 }, { id: 2 }]);
  expect(calls).toStrictEqual(2);
});

test("getPaginated: 非 2xx は HTTP ステータスとボディを含む HttpError", async () => {
  const mockFn = asFetch(() =>
    Promise.resolve(new Response("bad request body", { status: 400 })),
  );

  const error = await withMockedFetch(mockFn, () =>
    getPaginated("https://health.googleapis.com/v4/x", "token", "dataPoints"),
  ).then(
    () => expect.unreachable(),
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).message).toMatch(/HTTP 400/);
});

test("getPaginated: 配列キーが欠落している場合は proto3 の空配列省略として正常終端扱い (items は空)", async () => {
  // ページネーションの最終ページで dataPoints・nextPageToken の両方が省略された `{}` を模する。
  const mockFn = asFetch(() =>
    Promise.resolve(new Response(JSON.stringify({}), { status: 200 })),
  );

  const items = await withMockedFetch(mockFn, () =>
    getPaginated("https://health.googleapis.com/v4/x", "token", "dataPoints"),
  );
  expect(items).toStrictEqual([]);
});

test("getPaginated: 配列キーが存在するが配列でない場合は例外", async () => {
  const mockFn = asFetch(() =>
    Promise.resolve(
      new Response(JSON.stringify({ dataPoints: "not-an-array" }), {
        status: 200,
      }),
    ),
  );

  await expect(
    withMockedFetch(mockFn, () =>
      getPaginated("https://health.googleapis.com/v4/x", "token", "dataPoints"),
    ),
  ).rejects.toThrow(/配列でない/);
});

test("getPaginated: レスポンスがオブジェクトでない場合は例外", async () => {
  const mockFn = asFetch(() =>
    Promise.resolve(
      new Response(JSON.stringify("just a string"), { status: 200 }),
    ),
  );

  await expect(
    withMockedFetch(mockFn, () =>
      getPaginated("https://health.googleapis.com/v4/x", "token", "dataPoints"),
    ),
  ).rejects.toThrow(/オブジェクトでない/);
});

test("request: GET は body・Content-Type 無しで Authorization のみ付けて送り、本文を返す", async () => {
  let calls = 0;
  const mockFn = asFetch((input, init) => {
    calls++;
    expect(String(input)).toStrictEqual("https://health.googleapis.com/v4/x");
    if (!init) {
      throw new Error("init が渡されていない");
    }
    expect(init.method).toStrictEqual("GET");
    expect(
      (init.headers as Record<string, string>).Authorization,
    ).toStrictEqual("Bearer token");
    expect(
      (init.headers as Record<string, string | undefined>)["Content-Type"],
    ).toStrictEqual(undefined);
    expect(init.body).toStrictEqual(undefined);
    return Promise.resolve(new Response('{"name":"x"}', { status: 200 }));
  });
  const text = await request(
    "https://health.googleapis.com/v4/x",
    "token",
    "GET",
    undefined,
    mockFn,
  );
  expect(text).toStrictEqual('{"name":"x"}');
  expect(calls).toStrictEqual(1);
});

test("request: body を渡すと method・Content-Type・JSON 本文で送る", async () => {
  const mockFn = asFetch((_input, init) => {
    if (!init) {
      throw new Error("init が渡されていない");
    }
    expect(init.method).toStrictEqual("POST");
    expect(
      (init.headers as Record<string, string>)["Content-Type"],
    ).toStrictEqual("application/json");
    expect(init.body).toStrictEqual(JSON.stringify({ foo: "bar" }));
    return Promise.resolve(new Response('{"done":true}', { status: 200 }));
  });
  const text = await request(
    "https://health.googleapis.com/v4/x",
    "token",
    "POST",
    { foo: "bar" },
    mockFn,
  );
  expect(text).toStrictEqual('{"done":true}');
});

test("request: 非 2xx は HTTP ステータスとボディを含む HttpError", async () => {
  const mockFn = asFetch(() =>
    Promise.resolve(new Response("bad request body", { status: 400 })),
  );
  const error = await request(
    "https://health.googleapis.com/v4/x",
    "token",
    "PATCH",
    { foo: "bar" },
    mockFn,
  ).then(
    () => expect.unreachable(),
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(HttpError);
  expect((error as HttpError).message).toMatch(/HTTP 400/);
});

test("getPaginated: JSON として解釈できないレスポンスは生の SyntaxError ではなく本文付きの例外", async () => {
  const mockFn = asFetch(() =>
    Promise.resolve(new Response("not json", { status: 200 })),
  );

  await expect(
    withMockedFetch(mockFn, () =>
      getPaginated("https://health.googleapis.com/v4/x", "token", "dataPoints"),
    ),
  ).rejects.toThrow(/not json/);
});

test("dataPointsUrl: method の有無で URL を組み立てる", () => {
  expect(dataPointsUrl("steps")).toStrictEqual(
    "https://health.googleapis.com/v4/users/me/dataTypes/steps/dataPoints",
  );
  expect(dataPointsUrl("steps", "rollUp")).toStrictEqual(
    "https://health.googleapis.com/v4/users/me/dataTypes/steps/dataPoints:rollUp",
  );
});
