import { expect, test } from "bun:test";
import { parseKasel, prefectureOf, searchMountains } from "./kasel.ts";

const HTML = `
<tr id="tr_line"><td id="in_tb"><a href="kad.html?code=01150155&type=15&ba=hk">大雪山・赤岳</a></td>
<td id="in_tb"><a href="kad.html?code=01150010&type=15&ba=hk">大雪山・旭岳</a></td>
<td id="in_tb"><a href="kad.html?code=01150322&amp;type=15&amp;ba=hk">旭岳石室</a></td></tr>
`;

test("parseKasel: & と &amp; の両形式のアンカーを抽出する", () => {
  const entries = parseKasel(HTML, "hk");
  expect(entries.length).toStrictEqual(3);
  expect(entries[1]).toStrictEqual({
    code: "01150010",
    name: "大雪山・旭岳",
    ba: "hk",
  });
  expect(entries[2].name).toStrictEqual("旭岳石室");
});

test("parseKasel: ba の echo が要求と不一致なら例外 (CDN 別地域)", () => {
  expect(() => parseKasel(HTML, "th")).toThrow(/別地域/);
});

test("parseKasel: エントリ 0 件は例外 (構造変化)", () => {
  expect(() => parseKasel("<html></html>", "hk")).toThrow(/抽出できなかった/);
});

test("searchMountains: 部分一致で検索し code で重複排除する", () => {
  const entries = [
    ...parseKasel(HTML, "hk"),
    { code: "01150010", name: "大雪山・旭岳", ba: "hk" }, // 重複
  ];
  const hits = searchMountains(entries, "旭岳");
  expect(hits.map((h) => h.code)).toStrictEqual(["01150010", "01150322"]);
});

test("prefectureOf: code 先頭 2 桁から都道府県名を引く", () => {
  expect(prefectureOf("01150010")).toStrictEqual("北海道");
  expect(prefectureOf("19150004")).toStrictEqual("山梨県");
  expect(prefectureOf("99150000")).toStrictEqual("");
});

test("searchMountains: ヶ・ケ・が等の表記ゆれで一致し、name は元の表記のまま返す", () => {
  const entries = [
    { code: "20150001", name: "木曽駒ヶ岳", ba: "kk" },
    { code: "19150001", name: "甲斐駒ケ岳", ba: "kk" },
    { code: "19150002", name: "赤岳", ba: "kk" },
  ];
  const hits = searchMountains(entries, "駒ケ岳");
  expect(hits.map((h) => h.name)).toStrictEqual(["木曽駒ヶ岳", "甲斐駒ケ岳"]);
  expect(searchMountains(entries, "駒ヶ岳").map((h) => h.code)).toStrictEqual([
    "20150001",
    "19150001",
  ]);
  expect(searchMountains(entries, "駒ガ岳").map((h) => h.code)).toStrictEqual([
    "20150001",
    "19150001",
  ]);
});

test("searchMountains: 正規化は 5 字に限り、ケを含まない語の結果は変わらない", () => {
  const entries = [
    { code: "20150001", name: "木曽駒ヶ岳", ba: "kk" },
    { code: "19150002", name: "赤岳", ba: "kk" },
    { code: "19150003", name: "駒岳", ba: "kk" },
  ];
  expect(searchMountains(entries, "赤岳").map((h) => h.code)).toStrictEqual([
    "19150002",
  ]);
  expect(searchMountains(entries, "駒岳").map((h) => h.code)).toStrictEqual([
    "19150003",
  ]);
  expect(searchMountains(entries, "駒コ岳")).toStrictEqual([]);
});
