#!/usr/bin/env bun
import { parseCliArgs } from "./args.ts";
import { readAsset, writeAsset } from "./asset.ts";
import { cacheNonce, fetchDecoded } from "./http.ts";
import {
  BA_LIST,
  type MountainEntry,
  parseKasel,
  prefectureOf,
  searchMountains,
} from "./kasel.ts";

const BASE = "https://tenkura.n-kishou.co.jp/tk/kanko/kasel.html";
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

/** 全地域の kasel.html を取得・検証し、キャッシュを書き直す。 */
async function updateAsset(): Promise<Asset> {
  const entries: MountainEntry[] = [];
  for (const ba of BA_LIST) {
    const html = await fetchDecoded(
      `${BASE}?ba=${ba}&type=${TYPE}&_=${cacheNonce()}`,
    );
    entries.push(...parseKasel(html, ba));
  }
  const asset: Asset = {
    fetchedAt: new Date().toISOString(),
    source: `${BASE}?ba=<ba>&type=${TYPE}`,
    entries,
  };
  await writeAsset(ASSET_URL, asset);
  return asset;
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
    const asset = update
      ? await updateAsset()
      : await readAsset<Asset>(ASSET_URL, "tenkura-mountains.json");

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
