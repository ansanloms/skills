/** Discord の 1 メッセージの `content` の上限 (文字数)。 */
export const MESSAGE_LIMIT = 2000;

/**
 * 本文をコードポイント単位で `limit` ごとに分割する。
 * `Array.from` はサロゲートペアを 1 要素として扱うため、非 BMP の絵文字の途中では切れない
 * (数え方は従来の jq `length` と同じ)。空文字は空配列を返す。
 */
export function splitContent(
  text: string,
  limit: number = MESSAGE_LIMIT,
): string[] {
  const chars = Array.from(text);
  const chunks: string[] = [];
  for (let i = 0; i < chars.length; i += limit) {
    chunks.push(chars.slice(i, i + limit).join(""));
  }
  return chunks;
}

/** コードポイント数。 */
export function countCodePoints(text: string): number {
  return Array.from(text).length;
}
