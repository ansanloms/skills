import { afterEach, expect, spyOn, test } from "bun:test";
import { cacheNonce, fetchDecoded } from "./http.ts";

let spy: ReturnType<typeof spyOn<typeof globalThis, "fetch">> | undefined;

afterEach(() => {
  spy?.mockRestore();
});

function stubFetch(res: Response) {
  spy = spyOn(globalThis, "fetch").mockResolvedValue(res);
  return spy;
}

test("fetchDecoded: Shift_JIS をデコードし、ヘッダーを付けて取得する", async () => {
  // Shift_JIS の「山」
  const fetched = stubFetch(new Response(new Uint8Array([0x8e, 0x52])));
  expect(await fetchDecoded("https://example.invalid/")).toBe("山");
  expect(fetched.mock.calls[0]).toStrictEqual([
    "https://example.invalid/",
    { headers: { "User-Agent": "Mozilla/5.0", "Cache-Control": "no-cache" } },
  ]);
});

test("fetchDecoded: HTTP エラーは例外", async () => {
  stubFetch(new Response("", { status: 503 }));
  await expect(fetchDecoded("https://example.invalid/")).rejects.toThrow(
    "取得失敗 (HTTP 503): https://example.invalid/",
  );
});

test("cacheNonce: 数字だけを返す", () => {
  expect(cacheNonce()).toMatch(/^\d+$/);
});
