import { afterAll, expect, test } from "bun:test";
import { link, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readAsset, writeAsset } from "./asset.ts";

const dir = await mkdtemp(join(tmpdir(), "mw-asset-"));
const url = pathToFileURL(join(dir, "a.json"));

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

test("writeAsset: 既存のファイルを上書きせず、消してから作り直す", async () => {
  await writeAsset(url, { a: 1 });
  // 上書きならハードリンク先の内容も変わる。
  const linked = join(dir, "linked.json");
  await link(url, linked);
  await writeAsset(url, { a: 2 });
  expect(await Bun.file(linked).text()).toBe('{\n  "a": 1\n}\n');
  expect(await Bun.file(url).text()).toBe('{\n  "a": 2\n}\n');
  expect(await readAsset<{ a: number }>(url, "a.json")).toStrictEqual({ a: 2 });
});

test("readAsset: 壊れた JSON は例外", async () => {
  await Bun.write(Bun.file(url), "{");
  await expect(readAsset(url, "a.json")).rejects.toThrow(
    "キャッシュ (assets/a.json) が読めない。--update で生成する。",
  );
});
