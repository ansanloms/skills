/**
 * 引数の検証。ネットワークに出る前に、不正な値や URL の組み立てを壊す値を弾く。
 */

/** snowflake ID (数字のみ) を検証して返す。パス区切りなどを含む値で URL を組み立てさせない。 */
export function parseSnowflake(
  name: string,
  value: string | undefined,
): string {
  if (value === undefined || !/^\d{1,20}$/.test(value)) {
    throw new Error(`--${name} は数字の ID で指定する`);
  }
  return value;
}

/** 任意の snowflake。未指定なら undefined。 */
export function parseOptionalSnowflake(
  name: string,
  value: string | undefined,
): string | undefined {
  return value === undefined ? undefined : parseSnowflake(name, value);
}

/** 範囲付き整数。未指定なら undefined。範囲外・非整数はエラー。 */
export function parseIntInRange(
  name: string,
  value: string | undefined,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!/^-?\d+$/.test(value)) {
    throw new Error(`--${name} は整数で指定する`);
  }
  const n = Number(value);
  if (n < min || n > max) {
    throw new Error(`--${name} は ${min}〜${max} で指定する`);
  }
  return n;
}

/** 空でない文字列を要求する。 */
export function requireNonEmpty(
  name: string,
  value: string | undefined,
): string {
  if (value === undefined || value === "") {
    throw new Error(`--${name} は必須`);
  }
  return value;
}

/** 列挙値のいずれかであることを検証する。未指定なら undefined。 */
export function parseChoice<T extends string | number>(
  name: string,
  value: string | undefined,
  choices: readonly T[],
): T | undefined {
  if (value === undefined) {
    return undefined;
  }
  const hit = choices.find((c) => String(c) === value);
  if (hit === undefined) {
    throw new Error(`--${name} は ${choices.join("/")} のいずれかで指定する`);
  }
  return hit;
}

/** 値が `undefined` でないエントリだけからクエリ文字列を作る。1 つも無ければ undefined。 */
export function buildQuery(
  params: Record<string, string | number | undefined>,
): URLSearchParams | undefined {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) {
      q.set(k, String(v));
    }
  }
  return q.size === 0 ? undefined : q;
}

/** 絵文字引数を検証する。Unicode 絵文字か、カスタム絵文字の `name:id`。 */
export function parseEmoji(value: string | undefined): string {
  if (value === undefined || value === "") {
    throw new Error("--emoji は必須");
  }
  if (value.includes(":")) {
    if (!/^[A-Za-z0-9_]{2,32}:\d{1,20}$/.test(value)) {
      throw new Error("--emoji のカスタム絵文字は name:id の形で指定する");
    }
  } else if (/[\s/?#%]/.test(value) || value.length > 32) {
    throw new Error("--emoji が絵文字として不正");
  }
  return value;
}

/** ISO 8601 の日時文字列 (`2026-12-03T00:00:00Z` 形式) を検証して返す。未指定なら undefined。 */
export function parseIsoDateTime(
  name: string,
  value: string | undefined,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const m =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    );
  const valid =
    m !== null &&
    (() => {
      const [y, mo, d, h, mi, sec, oh, om] = [
        m[1],
        m[2],
        m[3],
        m[4],
        m[5],
        m[6] ?? "0",
        m[7] ?? "0",
        m[8] ?? "0",
      ].map(Number) as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      return (
        mo >= 1 &&
        mo <= 12 &&
        d >= 1 &&
        d <= daysInMonth &&
        h <= 23 &&
        mi <= 59 &&
        sec <= 59 &&
        oh <= 23 &&
        om <= 59
      );
    })();
  if (!valid) {
    throw new Error(
      `--${name} は ISO 8601 の日時 (例 2026-12-03T00:00:00Z) で指定する`,
    );
  }
  return value;
}
