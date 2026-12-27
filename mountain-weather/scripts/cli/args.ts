/**
 * CLI 引数のパース。`node:util` の parseArgs の throw を exit 1 に落とす。
 * 位置引数と空文字の値は受けない。空文字は検索の全件一致や数値の 0 として通るため。
 */
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";

/** 引数エラー。message と usage を stderr に出して exit 1 で終える。 */
export function exitUsage(message: string, usage: string): never {
  console.error(message);
  console.error(usage);
  process.exit(1);
}

/** 不正な引数なら message と usage を stderr に出して exit 1 で終える。 */
export function parseCliArgs<const O extends ParseArgsOptionsConfig>(
  options: O,
  usage: string,
) {
  let parsed;
  try {
    parsed = parseArgs({
      args: process.argv.slice(2),
      options,
      strict: true,
      allowPositionals: false,
    });
  } catch (e) {
    exitUsage(e instanceof Error ? e.message : String(e), usage);
  }
  const empty = Object.entries(parsed.values).find(([, v]) => v === "");
  if (empty !== undefined) {
    exitUsage(`--${empty[0]} に空文字は指定できない`, usage);
  }
  return parsed;
}
