/** キャッシュ (skill 内 assets/。コミットして配布する) の読み書き。 */

export async function writeAsset(url: URL, asset: unknown): Promise<void> {
  // Bun.write は既存のファイルを空にせず上書きする。先に消さないと、書き込みが
  // 途中で失敗したときに新旧が混ざった JSON が残り、readAsset がそれを読めてしまう。
  const file = Bun.file(url);
  try {
    await file.delete();
  } catch (e) {
    // 既に無い場合 (初回の生成、並行する --update が先に消した場合) は消す必要が無い。
    if ((e as { code?: string }).code !== "ENOENT") {
      throw e;
    }
  }
  await Bun.write(file, JSON.stringify(asset, null, 2) + "\n");
}

/** `name` はエラー文に出す assets/ 内のファイル名。 */
export async function readAsset<T>(url: URL, name: string): Promise<T> {
  try {
    return (await Bun.file(url).json()) as T;
  } catch {
    throw new Error(
      `キャッシュ (assets/${name}) が読めない。--update で生成する。`,
    );
  }
}
