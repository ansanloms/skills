import { readFile } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import { text as readStreamText } from "node:stream/consumers";
import type { RawFile } from "@discordjs/rest";

/** `--content` / `--content-file` の指定。 */
export type ContentArgs = {
  content?: string | undefined;
  contentFile?: string | undefined;
};

/** 外部入力 (ファイル・標準入力) の読み出し。テストでは差し替える。 */
export type Reader = {
  readText(path: string): Promise<string>;
  readBinary(path: string): Promise<Uint8Array>;
  readStdin(): Promise<string>;
};

export const defaultReader: Reader = {
  readText: (path) => readFile(path, "utf8"),
  readBinary: (path) => readFile(path),
  readStdin: () => readStreamText(process.stdin),
};

/**
 * 本文を得る。`--content` と `--content-file` は排他で、どちらも無ければ undefined。
 * `--content-file` は絶対パスか `-` (標準入力)。本文は加工せずそのまま返す。
 */
export async function resolveContent(
  args: ContentArgs,
  reader: Reader = defaultReader,
): Promise<string | undefined> {
  if (args.content !== undefined && args.contentFile !== undefined) {
    throw new Error("--content と --content-file は同時に指定できない");
  }
  if (args.content !== undefined) {
    return args.content;
  }
  if (args.contentFile === undefined) {
    return undefined;
  }
  if (args.contentFile === "-") {
    return await reader.readStdin();
  }
  if (!isAbsolute(args.contentFile)) {
    throw new Error("--content-file は絶対パスか - (標準入力) で指定する");
  }
  return await reader.readText(args.contentFile);
}

/** `--file` の絶対パスを読み、`@discordjs/rest` の添付 (RawFile) にする。名前は basename。 */
export async function readAttachments(
  paths: readonly string[],
  reader: Reader = defaultReader,
): Promise<RawFile[]> {
  const files: RawFile[] = [];
  for (const p of paths) {
    if (!isAbsolute(p)) {
      throw new Error(`--file は絶対パスで指定する: ${p}`);
    }
    files.push({ name: basename(p), data: await reader.readBinary(p) });
  }
  return files;
}
