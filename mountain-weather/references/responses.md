# レスポンスの実サンプル

各コマンドの出力をパースするときに読む。キーの意味と判断の手順は、各項目が挙げる参照元のファイルにある。

- 富士山のアメダス実測 (`curl` で `amedas/data/point/50066/`):`jma.md` の「例外: 富士山だけは山頂の実測気温が取れる」から参照する。
- てんくら find-mountain:`tenkura.md` の「山のコードを引く」から参照する。
- てんくら fetch-index:`tenkura.md` の「登山指数を取得する」から参照する。
- 気象庁 find-area:`jma.md` の「区域コードを引く (find-area)」から参照する。
- 気象庁 forecast:`jma.md` の「予報を取得する (forecast)」から参照する。
- Open-Meteo fetch-openmeteo:`open-meteo.md` から参照する。

## 富士山のアメダス実測

### 時間ブロックの JSON

```sh
curl -s "https://www.jma.go.jp/bosai/amedas/data/point/50066/20260810_12.json"
```

12 時ブロック (12:00〜14:50 を覆う) の開始直後は 12:00・12:10 の 2 レコードしか無く、ブロックの残り時間分はまだ無い。

```jsonc
{
  "20260810120000": {
    // 毎正時のレコードには温度以外の要素も入る
    "pressure": [647.0, 0], // [値, 品質フラグ]。フラグ 0 = 正常
    "temp": [6.0, 0],
    "humidity": [14, 0]
    // snow1h/6h/12h/24h, sun10m, sun1h, maxTempTime, maxTemp, minTempTime, minTemp, gustTime は省略
  },
  "20260810121000": {
    // 毎正時以外は humidity・pressure のキー自体が無い (temp 以外の要素は残る)
    "temp": [5.8, 0]
    // sun10m, sun1h, maxTempTime, maxTemp, minTempTime, minTemp, gustTime は省略
  }
}
```

### 未到来ブロックの 404

15 時ブロックがまだ始まっていない時刻に引いた応答:。

```sh
curl -sS -D - -o /dev/null "https://www.jma.go.jp/bosai/amedas/data/point/50066/20260810_15.json"
```

```text
HTTP/2 404
content-type: text/html
content-length: 2203
...
```

本文は JSON ではなく `<title>404｜気象庁</title>` を含む HTML ページ。

## てんくら find-mountain

`bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/find-mountain.ts" --name=旭岳` の出力。`fetchedAt` はキャッシュ生成時刻で、実行日ではない。

```json
{
  "query": "旭岳",
  "fetchedAt": "2026-07-05T18:09:19.716Z",
  "matches": [
    { "code": "01150322", "name": "旭岳石室", "ba": "hk", "pref": "北海道" },
    { "code": "01150010", "name": "大雪山・旭岳", "ba": "hk", "pref": "北海道" },
    { "code": "07150027", "name": "旭岳", "ba": "th", "pref": "福島県" }
  ]
}
```

0 件のとき (`--name=存在しない山XYZ`)。stdout は空で、stderr に次のメッセージが出て exit 1 で終わる。

```text
「存在しない山XYZ」が 0 件。キャッシュ (2026-07-05T18:09:19.716Z 取得) が古い可能性がある。--update を付けて取り直してから再判断する。
```

## てんくら fetch-index

### 出力

`bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/fetch-index.ts" --code=01150271` の出力。`tables[]` は複数あるが、構造が読み取れる先頭 1 テーブル分に絞り、`fingerprint` は省略した。

```jsonc
{
  "code": "01150271",
  "title": "青山の天気 | てんきとくらす [天気と生活情報]",
  "note": "2 回取得が一致", // どの版を採用したか
  // "fingerprint" は省略 (キャッシュ照合用の内部値)
  "tables": [
    {
      "kind": "timeband", // 時刻列 = timeband / 日付列 = weekly
      "heading": "今日8/10(月)",
      "columns": ["00", "03", "06", "09", "12", "15", "18", "21"],
      "index": [null, null, null, null, null, "A", "A", "A"], // 過去時間帯は null
      "levels": [
        {
          "alt": "高度760m付近",
          "hPa": 925,
          "temp": [null, null, null, null, null, 16, 17, 17],
          "wind": [
            { "dir": null, "ms": null }
            // ... (過去時間帯は dir/ms とも null)
            // 15/18/21 時は { "dir": "N", "ms": 4 } 等の直近時間帯の予報値 (実況ではない)
          ]
        }
        // 950hPa の level, 明日 (timeband) / 週間予報 (weekly) の table は省略
      ]
    }
  ]
}
```

### 停止するとき

存在しないコードの例 (`--code=99999999`)。stdout は空で、stderr に次のメッセージが出て exit 1 で終わる。

```text
登山指数が見つからない。type=15 の付け忘れ、または HTML 構造の変化の可能性。値を捏造せず停止する。
```

## 気象庁 find-area

### 出力

`bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/find-area.ts" --municipality=富士宮市` の出力。`fetchedAt` はキャッシュ生成時刻で、実行日ではない。

```json
{
  "query": "富士宮市",
  "fetchedAt": "2026-07-05T18:09:19.988Z",
  "matches": [
    {
      "class20": { "code": "2220700", "name": "富士宮市" },
      "class10": { "code": "220030", "name": "東部" },
      "office": { "code": "220000", "name": "静岡県" }
    }
  ]
}
```

### 0 件のとき

`--municipality=存在しない市XYZ`。stdout は空で、stderr に次のメッセージが出て exit 1 で終わる。

```text
「存在しない市XYZ」が 0 件。より広い市名・近隣地名で引き直すか、キャッシュ (2026-07-05T18:09:19.988Z 取得) が古い可能性があれば --update を付けて取り直す。
```

## 気象庁 forecast

`references/jma.md` の `jq` 3 コマンド (天気・風、降水確率、気温) の出力。数値・予報文はサンプルの時点のもの。

```jsonc
// 天気・風
{
  "area": "東部",
  "weathers": [
    "晴れ　後　くもり　夜遅く　雨　所により　昼過ぎ　から　雷を伴い　激しく　降る",
    "くもり　朝晩　雨　所により　雷　を伴う",
    "くもり　時々　雨"
  ],
  "winds": ["東の風", "東の風　日中　西の風", "東の風"]
}
// 降水確率
{ "area": "東部", "pops": ["30", "50", "50", "30", "30", "50"] }
// 気温 (アメダス地点。富士宮口の登山口に近いのは三島。他地点は省略)
{ "name": "三島", "temps": ["33", "33", "25", "29"] }
```

## Open-Meteo fetch-openmeteo

### 出力

`bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/fetch-openmeteo.ts" --lat=35.3606 --lon=138.7274 --elevation=3776` の出力。`hourly[]` は `--days` × 24 レコード続くが、構造が読み取れる先頭 1 レコード分に絞った。

```jsonc
{
  "source": "Open-Meteo (https://open-meteo.com/)",
  "license": "CC BY 4.0",
  "latitude": 35.35, // モデル格子に丸めた値が返る
  "longitude": 138.75,
  "elevation": 3776,
  "timezone": "Asia/Tokyo",
  "units": {
    "temperature_2m": "°C",
    "relative_humidity_2m": "%",
    "wind_speed_10m": "m/s",
    "wind_gusts_10m": "m/s",
    "precipitation": "mm",
    "precipitation_probability": "%",
    "freezing_level_height": "m",
    "weather_code": "wmo code"
  },
  "hourly": [
    {
      "time": "2026-08-10T00:00",
      "temperature_2m": 1.7,
      "relative_humidity_2m": 95,
      "wind_speed_10m": 3.24,
      "wind_gusts_10m": 5.9,
      "precipitation": 0,
      "precipitation_probability": 41,
      "freezing_level_height": 4930,
      "weather_code": 2
    }
    // 以降 1 時間ごと × --days 日分 ...
  ]
}
```

### 引数が不正なとき

`--elevation=abc` の例。stdout は空で、stderr に次のメッセージが出て exit 1 で終わる。標高の不一致・HTTP エラー・`error: true` で停止したときのメッセージのサンプルは無い。

```text
--elevation が数値でない: abc
```
