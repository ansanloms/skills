/**
 * 未知のオプションの検出。gunshi は定義に無いオプションを黙って無視するため、
 * 綴り違い (`--replyTo` 等) のまま書き込み系が実行されないよう、実処理の前に弾く。
 */

const camelToKebab = (s: string): string =>
  s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * サブコマンドの引数 (argv の先頭の非オプション語以降) から、定義に無いオプションを探す。
 * 比較は kebab-case。`--opt=value` は名前部分だけを見る。`--` 以降は見ない。
 * 見つけたオプション (argv 上の表記) を返す。無ければ undefined。
 */
export function findUnknownOption(
  argv: readonly string[],
  subCommands: Record<string, { args?: Record<string, unknown> }>,
): string | undefined {
  const sub = argv.find((t) => !t.startsWith("-"));
  if (sub === undefined || !Object.hasOwn(subCommands, sub)) {
    return undefined;
  }
  const known = new Set([
    "help",
    "version",
    ...Object.keys(subCommands[sub]?.args ?? {}).map(camelToKebab),
  ]);
  const shorts = new Set(["h", "v"]);
  for (const t of argv.slice(argv.indexOf(sub) + 1)) {
    if (t === "--") {
      return undefined;
    }
    const long = /^--([A-Za-z][^=]*)/.exec(t);
    if (long !== null) {
      if (!known.has(long[1]!)) {
        return `--${long[1]}`;
      }
      continue;
    }
    const short = /^-([A-Za-z])/.exec(t);
    if (short !== null && !shorts.has(short[1]!)) {
      return `-${short[1]}`;
    }
  }
  return undefined;
}
