import { expect, test } from "bun:test";

type RuleOptions = Record<string, unknown>;
type Preset = { rules: Record<string, unknown> };

const config = (await Bun.file(new URL("./.textlintrc.json", import.meta.url)).json()) as {
  rules: Record<string, unknown>;
};

// .textlintrc.json の preset キーと、それを提供するパッケージ。
const presets: Record<string, string> = {
  "preset-ja-technical-writing": "textlint-rule-preset-ja-technical-writing",
  "preset-ja-spacing": "textlint-rule-preset-ja-spacing",
  "preset-jtf-style": "textlint-rule-preset-jtf-style",
  "@textlint-ja/preset-ai-writing": "@textlint-ja/textlint-rule-preset-ai-writing",
};

// ai-writing は `{ default: { rules, rulesConfig } }` の形で出てくるため、あれば `.default` を剥がす。
async function loadPreset(pkg: string): Promise<Preset> {
  const mod = (await import(pkg)) as Preset & { default?: Preset };
  return mod.default ?? mod;
}

const loaded = await Promise.all(
  Object.entries(presets).map(async ([key, pkg]) => ({ key, preset: await loadPreset(pkg) })),
);

// preset に無いキーは textlint が無視してエラーにしないため、typo を自前で検出する。
test("preset の下に書いた各ルール名が、その preset に実在する", () => {
  for (const { key, preset } of loaded) {
    const options = config.rules[key] as RuleOptions;
    expect(typeof options, `${key} の設定がオブジェクトでない`).toBe("object");
    for (const name of Object.keys(options)) {
      expect(name in preset.rules, `${key} に存在しないルール: ${name}`).toBe(true);
    }
  }
});

test("4 preset のルール数の合計が 76 で、preset 間に同名ルールが無い", () => {
  const names = loaded.flatMap(({ preset }) => Object.keys(preset.rules));
  expect(names.length).toBe(76);
  expect(new Set(names).size).toBe(names.length);
});

test("@proofdict/proofdict の options に dictURL がある", () => {
  const options = config.rules["@proofdict/proofdict"] as RuleOptions;
  expect(typeof options.dictURL).toBe("string");
});

test("package.json の依存が .textlintrc.json の参照先を含む", async () => {
  const pkg = (await Bun.file(new URL("./package.json", import.meta.url)).json()) as {
    dependencies: Record<string, string>;
  };
  const expected = [...Object.values(presets), "@proofdict/textlint-rule-proofdict"];
  for (const name of expected) {
    expect(name in pkg.dependencies, `dependencies に ${name} が無い`).toBe(true);
  }
});

// 最上位に解決できない rule 名が 1 つでもあると、textlint は全 rule を無効にする (`No rules found`)。
test(".textlintrc.json の rules の最上位キーが 4 preset と @proofdict/proofdict だけである", () => {
  const expected = [...Object.keys(presets), "@proofdict/proofdict"].sort();
  expect(Object.keys(config.rules).sort()).toStrictEqual(expected);
});
