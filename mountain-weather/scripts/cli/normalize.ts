/**
 * 検索の照合用に表記ゆれを寄せる。
 * 「ヶ」「ケ」「ｹ」「ヵ」「ゕ」「ゖ」「が」「ガ」を 1 文字に揃えるだけで、他の文字は変えない
 * (広げると別の地名を拾う)。出力には使わず、照合にだけ使う。
 */
export function normalizeForSearch(s: string): string {
  return s.replace(/[ヶケｹヵゕゖがガ]/g, "ケ");
}

/** 表記ゆれを無視した部分一致。 */
export function includesLoose(target: string, query: string): boolean {
  return normalizeForSearch(target).includes(normalizeForSearch(query));
}
