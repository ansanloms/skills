#!/usr/bin/env bun
import { parseCliArgs } from "./args.ts";
import { type AreaData, resolveMunicipality, stripAreaJson } from "./area.ts";

const USAGE =
  "usage: find-area --municipality=<市町村・地区名> [--update] | find-area --update";
const SOURCE = "https://www.jma.go.jp/bosai/common/const/area.json";

/** キャッシュの置き場所 (skill 内 assets/。コミットして配布する)。 */
const ASSET_URL = new URL("../../assets/jma-area.json", import.meta.url);

type Asset = { fetchedAt: string; source: string } & AreaData;

/** area.json を取得し、必要部分のみに正規化する。 */
async function updateAsset(): Promise<Asset> {
  const nonce = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const res = await fetch(`${SOURCE}?_=${nonce}`, {
    headers: { "Cache-Control": "no-cache" },
  });
  if (!res.ok) {
    throw new Error(`取得失敗 (HTTP ${res.status}): ${SOURCE}`);
  }
  const data = stripAreaJson(await res.json());
  const asset: Asset = {
    fetchedAt: new Date().toISOString(),
    source: SOURCE,
    ...data,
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
      "キャッシュ (assets/jma-area.json) が読めない。--update で生成する。",
    );
  }
}

// 気象庁 area.json のキャッシュから、市町村・地区名で細分区 (class10) と気象台 (office) を検索する。
const { values } = parseCliArgs(
  {
    // 登山口の市町村・地区名 (部分一致。例: 富士宮市、松本市乗鞍上高地)
    municipality: { type: "string", short: "m" },
    // area.json を取得しキャッシュを書き直す
    update: { type: "boolean", short: "u", default: false },
  },
  USAGE,
);

async function main(): Promise<void> {
  const { municipality, update } = values;

  if (municipality === undefined && !update) {
    console.error(USAGE);
    process.exit(1);
  }

  try {
    const asset = update ? await updateAsset() : await readAsset();

    if (municipality === undefined) {
      console.log(
        JSON.stringify(
          {
            updated: true,
            fetchedAt: asset.fetchedAt,
            class20Count: Object.keys(asset.class20s).length,
          },
          null,
          2,
        ),
      );
      return;
    }

    const matches = resolveMunicipality(asset, municipality);

    if (matches.length === 0 && !update) {
      console.error(
        `「${municipality}」が 0 件。より広い市名・近隣地名で引き直すか、キャッシュ (${asset.fetchedAt} 取得) が古い可能性があれば --update を付けて取り直す。`,
      );
      process.exit(1);
    }

    console.log(
      JSON.stringify(
        { query: municipality, fetchedAt: asset.fetchedAt, matches },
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
