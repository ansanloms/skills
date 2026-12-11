/** `--port` の値を 1〜65535 の整数として解釈する。範囲外・整数でない文字列は undefined。 */
export function parsePort(value: string): number | undefined {
  if (!/^\d+$/.test(value)) {
    return undefined;
  }
  const port = Number(value);
  return port >= 1 && port <= 65535 ? port : undefined;
}
