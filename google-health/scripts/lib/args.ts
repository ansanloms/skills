import { parseArgs } from "node:util";
import type { ParseArgsOptionsConfig } from "node:util";

/** usage 行 (と理由) を stderr に出して exit 1 で終える。 */
export function exitUsage(usage: string, message?: string): never {
  if (message !== undefined) {
    console.error(message);
  }
  console.error(usage);
  process.exit(1);
}

/**
 * process.argv の引数を strict で解析する。未知オプション・型の不一致で parseArgs が
 * throw したら、そのメッセージと usage を stderr に出して exit 1 で終える。
 */
export function parseCliArgs<const O extends ParseArgsOptionsConfig>(
  options: O,
  usage: string,
  allowPositionals: boolean = false,
) {
  try {
    return parseArgs({
      args: process.argv.slice(2),
      options,
      allowPositionals,
      strict: true,
    });
  } catch (e) {
    return exitUsage(usage, e instanceof Error ? e.message : String(e));
  }
}
