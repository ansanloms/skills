/** 1 行のエラー文に添える理由。`code` があれば code、無ければメッセージの最初の行。 */
export function errorReason(e: unknown): string {
  const code = (e as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string") {
    return code;
  }
  return (e instanceof Error ? e.message : String(e)).split(/\r?\n/)[0];
}
