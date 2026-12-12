# タイルの生レスポンス

SKILL.md のコマンドが取るタイルの生の形と、線が無いときの 404 の形。コマンドの出力が想定と食い違うときに、タイルの属性を直接読む場面で使う。

どちらも `curl` で取った実物から、構造が読み取れる範囲に絞っている。

## 線路のタイル (`experimental_railcl`)

`https://cyberjapandata.gsi.go.jp/xyz/experimental_railcl/16/58211/25807.geojson` (HTTP 200)。`features` は 22 件あり、先頭の 1 件だけを載せる。それ以降は省略している。

```json
{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"LineString","coordinates":[[139.7663325,35.677457778],[139.765145278,35.677706944]]},"properties":{"class":"RailCL","rID":"50313-12843-i-1179","lfSpanFr":"2016-05-17","lfSpanTo":"","tmpFlg":0,"orgGILvl":"25000","ftCode":"8201","admCode":"","devDate":"","type":"普通鉄道（ＪＲ）","snglDbl":"駅部分","railState":"地下","lvOrder":0,"staCode":"40207002792","rtCode":"40201000065"}}, "... (残り 21 件を省略)"]}
```

座標は `[経度, 緯度]` の順。コマンドが使う属性は `class` (`RailCL`)・`type`・`railState`・`snglDbl` (`駅部分` なら駅の区間)。

## 道路のタイル (`experimental_rdcl`)

`https://cyberjapandata.gsi.go.jp/xyz/experimental_rdcl/16/58211/25807.geojson` (HTTP 200)。`features` は 122 件あり、先頭の 1 件だけを載せる。それ以降は省略している。

```json
{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"LineString","coordinates":[[139.766250889,35.675969056],[139.766458611,35.676036139],[139.766666667,35.675970917]]},"properties":{"class":"RdCL","rID":"50313-12843-i-1237","lfSpanFr":"2016-05-17","lfSpanTo":"","tmpFlg":0,"orgGILvl":"2500","ftCode":"2701","admCode":"","devDate":"","type":"通常部","rdCtg":"市区町村道等","state":"通常部","lvOrder":0,"name":"","comName":"","admOfcRd":"","rnkWidth":"3m-5.5m未満","Width":"","sectID":"","tollSect":"無料","medSect":0,"motorway":9,"repLtdLvl":25000,"rtCode":""}}, "... (残り 121 件を省略)"]}
```

コマンドが使う属性は `class` (`RdCL`)・`rdCtg`・`state`・`motorway`・`rnkWidth`。ここでは `motorway` が `9` で、`1` (自動車専用道路) ではない。

## 線が無いときの 404

線が 1 本も無いタイルは、JSON ではなく S3 のエラー (XML) が HTTP 404 で返る。`https://cyberjapandata.gsi.go.jp/xyz/experimental_railcl/16/58226/25858.geojson` (東京湾上) の本文は次のとおり。`RequestId` と `HostId` は実行ごとに変わるので省略している。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message><Key>xyz/experimental_railcl/16/58226/25858.geojson</Key><RequestId>(省略)</RequestId><HostId>(省略)</HostId></Error>
```

`curl -f` はこの本文を出さず、標準エラーに `curl: (22) The requested URL returned error: 404` を出す。同じ位置 (緯度 35.45、経度 139.85、半径 30) でコマンドが返す出力は `{"failed":[],"near":[]}`。
