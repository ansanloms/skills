import { expect, test } from "bun:test";
import { resolveMunicipality, stripAreaJson } from "./area.ts";

const RAW = {
  offices: { "220000": { name: "静岡県", extra: "落とされる" } },
  class10s: { "220030": { name: "東部", parent: "220000" } },
  class15s: { "220012": { name: "富士山南東", parent: "220030" } },
  class20s: {
    "2220700": { name: "富士宮市", parent: "220012" },
    "2220100": { name: "親の欠けた市", parent: "999999" },
  },
};

test("stripAreaJson: 必要フィールドのみ残し余分を落とす", () => {
  const data = stripAreaJson(RAW);
  expect(data.offices["220000"]).toStrictEqual({ name: "静岡県", parent: "" });
  expect(data.class10s["220030"]).toStrictEqual({
    name: "東部",
    parent: "220000",
  });
});

test("stripAreaJson: セクション欠落は例外 (構造変化)", () => {
  expect(() => stripAreaJson({ offices: {} })).toThrow(/class10s/);
});

test("resolveMunicipality: class20 → class15 → class10 → office を辿る", () => {
  const matches = resolveMunicipality(stripAreaJson(RAW), "富士宮");
  expect(matches).toStrictEqual([
    {
      class20: { code: "2220700", name: "富士宮市" },
      class10: { code: "220030", name: "東部" },
      office: { code: "220000", name: "静岡県" },
    },
  ]);
});

test("resolveMunicipality: 親の欠けたエントリは候補から除く", () => {
  expect(resolveMunicipality(stripAreaJson(RAW), "親の欠けた")).toStrictEqual(
    [],
  );
});

test("resolveMunicipality: 不一致は空配列", () => {
  expect(resolveMunicipality(stripAreaJson(RAW), "存在しない市")).toStrictEqual(
    [],
  );
});

test("resolveMunicipality: ヶ・ケ・が等の表記ゆれで一致し、name は元の表記のまま返す", () => {
  const raw = {
    offices: { "140000": { name: "神奈川県" } },
    class10s: { "140010": { name: "東部", parent: "140000" } },
    class15s: { "140011": { name: "湘南", parent: "140010" } },
    class20s: {
      "1420300": { name: "茅ヶ崎市", parent: "140011" },
      "1420400": { name: "藤沢市", parent: "140011" },
    },
  };
  for (const q of ["茅ヶ崎", "茅ケ崎", "茅が崎", "茅ガ崎"]) {
    const matches = resolveMunicipality(stripAreaJson(raw), q);
    expect(matches.map((m) => m.class20.name)).toStrictEqual(["茅ヶ崎市"]);
  }
  expect(
    resolveMunicipality(stripAreaJson(raw), "藤沢").map((m) => m.class20.name),
  ).toStrictEqual(["藤沢市"]);
});
