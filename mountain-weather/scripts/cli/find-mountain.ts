#!/usr/bin/env bun
import { parseCliArgs } from "./args.ts";
import {
  BA_LIST,
  type MountainEntry,
  parseKasel,
  prefectureOf,
  searchMountains,
} from "./kasel.ts";

const BASE = "https://tenkura.n-kishou.co.jp/tk/kanko/kasel.html";
const UA = "Mozilla/5.0";
const USAGE =
  "usage: find-mountain --name=<山名> [--update] | find-mountain --update";
const TYPE = "15"; // 登山カテゴリ固定

/** キャッシュの置き場所 (skill 内 assets/。コミットして配布する)。 */
const ASSET_URL = new URL(
  "../../assets/tenkura-mountains.json",
  import.meta.url,
);

type Asset = {
  fetchedAt: string;
  source: string;
  entries: MountainEntry[];
};

/** Shift_JIS の kasel.html を取得し UTF-8 文字列にデコードする。 */
async function fetchDecoded(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Cache-Control": "no-cache" },
  });
  if (!res.ok) {
    throw new Error(`取得失敗 (HTTP ${res.status}): ${url}`);
  }
  const buf = await res.arrayBuffer();
  return new TextDecoder("shift-jis").decode(buf);
}

/** 全地域の kasel.html を取得・検証し、キャッシュを書き直す。 */
async function updateAsset(): Promise<Asset> {
  const entries: MountainEntry[] = [];
  for (const ba of BA_LIST) {
    const nonce = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const html = await fetchDecoded(`${BASE}?ba=${ba}&type=${TYPE}&_=${nonce}`);
    entries.push(...parseKasel(html, ba));
  }
  const asset: Asset = {
    fetchedAt: new Date().toISOString(),
    source: `${BASE}?ba=<ba>&type=${TYPE}`,
    entries,
  };
  // Bun.write は既存のファイルを空にせず上書きする。先に消さないと、書き込みが
  // 途中で失敗したときに新旧が混ざった JSON が残り、readAsset がそれを読めてしまう。
  const file = Bun.file(ASSET_URL);
  try {
    await file.delete();
  } catch (e) {
    // 既に無い場合 (初回の生成、並行する --update が先に消した場合) は消す必要が無い。
    if ((e as { code?: string }).code !== "ENOENT") {
      throw e;
    }
  }
  await Bun.write(file, JSON.stringify(asset, null, 2) + "\n");
  return asset;
}

async function readAsset(): Promise<Asset> {
  try {
    return JSON.parse(await Bun.file(ASSET_URL).text()) as Asset;
  } catch {
    throw new Error(
      "キャッシュ (assets/tenkura-mountains.json) が読めない。--update で生成する。",
    );
  }
}

// てんくらの山リストのキャッシュから山名で code を検索する (--update でキャッシュを取り直す)。
const { values } = parseCliArgs(
  {
    // 山名 (部分一致)
    name: { type: "string", short: "n" },
    // 全地域の kasel.html を取得しキャッシュを書き直す
    update: { type: "boolean", short: "u", default: false },
  },
  USAGE,
);

async function main(): Promise<void> {
  const { name, update } = values;

  if (name === undefined && !update) {
    console.error(USAGE);
    process.exit(1);
  }

  try {
    const asset = update ? await updateAsset() : await readAsset();

    if (name === undefined) {
      console.log(
        JSON.stringify(
          {
            updated: true,
            fetchedAt: asset.fetchedAt,
            count: asset.entries.length,
          },
          null,
          2,
        ),
      );
      return;
    }

    const matches = searchMountains(asset.entries, name).map((e) => ({
      ...e,
      pref: prefectureOf(e.code),
    }));

    if (matches.length === 0 && !update) {
      console.error(
        `「${name}」が 0 件。キャッシュ (${asset.fetchedAt} 取得) が古い可能性がある。--update を付けて取り直してから再判断する。`,
      );
      process.exit(1);
    }

    console.log(
      JSON.stringify(
        { query: name, fetchedAt: asset.fetchedAt, matches },
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}

await main();
