import { test } from "node:test";
import assert from "node:assert/strict";
import { readAttachments, resolveContent, type Reader } from "./content.ts";

const reader: Reader = {
  readText: async (p) => `text:${p}`,
  readBinary: async (p) => new TextEncoder().encode(`bin:${p}`),
  readStdin: async () => "stdin-body",
};

test("resolveContent: --content はそのまま返す", async () => {
  assert.equal(await resolveContent({ content: "hi\n" }, reader), "hi\n");
});

test("resolveContent: 両方無ければ undefined", async () => {
  assert.equal(await resolveContent({}, reader), undefined);
});

test("resolveContent: --content-file の絶対パスを読む", async () => {
  assert.equal(
    await resolveContent({ contentFile: "/tmp/a.txt" }, reader),
    "text:/tmp/a.txt",
  );
});

test("resolveContent: --content-file - は標準入力", async () => {
  assert.equal(
    await resolveContent({ contentFile: "-" }, reader),
    "stdin-body",
  );
});

test("resolveContent: 相対パスはエラー", async () => {
  await assert.rejects(
    resolveContent({ contentFile: "a.txt" }, reader),
    /絶対パス/,
  );
});

test("resolveContent: 両方指定はエラー", async () => {
  await assert.rejects(
    resolveContent({ content: "x", contentFile: "/tmp/a" }, reader),
    /同時に指定できない/,
  );
});

test("resolveContent: 空文字の --content も指定済みとして返す", async () => {
  assert.equal(await resolveContent({ content: "" }, reader), "");
});

test("readAttachments: 絶対パスを読み、名前は basename", async () => {
  const files = await readAttachments(
    ["/tmp/x/small.png", "/tmp/doc.pdf"],
    reader,
  );
  assert.deepEqual(
    files.map((f) => f.name),
    ["small.png", "doc.pdf"],
  );
  assert.equal(
    new TextDecoder().decode(files[0]!.data as Uint8Array),
    "bin:/tmp/x/small.png",
  );
});

test("readAttachments: 相対パスはエラー", async () => {
  await assert.rejects(readAttachments(["small.png"], reader), /絶対パス/);
});
