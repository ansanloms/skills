import { resolve } from "node:path";

/** この package の scripts ディレクトリ。 */
const SCRIPTS_DIR = resolve(import.meta.dirname, "..");

/** エラー文で案内する、`cli/<name>.ts` の起動コマンド (引数なし)。 */
export function startCommand(name: string): string {
  return `bun --cwd="${SCRIPTS_DIR}" cli/${name}.ts`;
}
