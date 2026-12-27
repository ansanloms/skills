/** てんくら・気象庁の取得で共有する HTTP の処理。 */

const UA = "Mozilla/5.0";

/** キャッシュ回避のクエリに付ける値。 */
export function cacheNonce(): string {
  return `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
}

/** Shift_JIS のページを取得し UTF-8 文字列にデコードする。 */
export async function fetchDecoded(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Cache-Control": "no-cache" },
  });
  if (!res.ok) {
    throw new Error(`取得失敗 (HTTP ${res.status}): ${url}`);
  }
  const buf = await res.arrayBuffer();
  return new TextDecoder("shift-jis").decode(buf);
}
