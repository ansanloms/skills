/**
 * CLI 引数のパース。`node:util` の parseArgs の throw を exit 1 に落とす。
 * 位置引数は受けない。
 */
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";

/** 不正な引数なら message と usage を stderr に出して exit 1 で終える。 */
export function parseCliArgs<const O extends ParseArgsOptionsConfig>(
  options: O,
  usage: string,
) {
  try {
    return parseArgs({
      args: process.argv.slice(2),
      options,
      strict: true,
      allowPositionals: false,
    });
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    console.error(usage);
    process.exit(1);
  }
}
