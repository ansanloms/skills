# 応答の実物と出力の項目

SKILL.md の `jq` の式を書き換えるとき、出力の項目の意味を確かめるとき、応答が想定と違うときに読む。

## 最新の位置 (`GET /api/0/last`)

応答の実物を 1 件示す。東京駅の座標と、作り物の user `alice`・device `phone` を使い、2026-12-07 に SKILL.md の「最新の位置」の `curl` (`jq` なし) で取得した。`tzname` が 2 回出るのは Recorder の応答のとおりである。

```json
{"_type":"location","lat":35.681236,"lon":139.767125,"tst":1796577455,"acc":10,"alt":5,"batt":90,"tid":"ph","tzname":"Asia/Tokyo","_http":true,"topic":"owntracks/alice/phone","username":"alice","device":"phone","ghash":"xn76urx","isotst":"2026-12-06T17:17:35Z","disptst":"2026-12-06 17:17:35","tzname":"Asia/Tokyo","isolocal":"2026-12-07T02:17:35+0900"}
```

SKILL.md の `jq` の出力の項目。

- `user`・`device`: 利用者と端末
- `lat`・`lon`: 緯度と経度
- `time`: 位置を取得した時刻 (UTC)
- `age_min`: 位置を取得してから現在までの分 (切り捨て)
- `acc_m`: 位置の誤差 (m)
- `alt_m`: 高度 (m)
- `batt`: 端末の電池残量 (%)

端末が送らなかった項目は `null` になる。

## 履歴 (`GET /api/0/locations`)

`jq` の式がやっていること。

- 位置だけを取り出し (`_type` が `location`)、取得時刻 `tst` の昇順に並べ直す。API は受信順で返す。圏外でためた位置は後からまとめて届くので、並べ直しが要る。
- 同じ `tst` の重複を除く。API は除かない。

出力の項目。

- `segments`: 隣り合う 2 つの位置の間 (区間) を、時刻の昇順に並べたもの。
  - `from`・`to`: 区間の開始と終了の時刻 (JST)
  - `min`: 区間の長さ (分)
  - `km`: 直線距離 (km)
  - `kmh`: 平均の速さ (km/h)
  - `acc_m`: 両端の位置の誤差 (m)
  - `lat`・`lon`: 区間の終わりの位置。
  - `vel`: 区間の終わりの位置で端末が測った速さ (km/h)。2 点の間の平均ではない。
  - `cog`: 区間の終わりの位置で端末が測った進行方向 (度、北が 0 で時計回り)。iOS だけが送る。
  - `vel`・`cog` は、端末が 0 のときは送らないので `null` になる。止まっている位置では `null` が普通である。
- `total_km`: 間が 30 分を超えない区間の `km` の合計。

Recorder の応答の形を実物で示す。東京駅・新橋駅の座標と、作り物の user `alice`・device `phone` を使い、2026-12-07 に次の `curl` で取得した。

```sh
curl -sS -G "$OWNTRACKS_RECORDER_URL/api/0/locations" --data-urlencode 'user=alice' --data-urlencode 'device=phone' --data-urlencode 'fields=tst,lat,lon,acc' --data-urlencode 'limit=2'
```

```json
{"count":2,"data":[{"tst":1796577455,"lat":35.681236,"lon":139.767125,"acc":10},{"tst":1796576855,"lat":35.666379,"lon":139.758331,"acc":10}],"status":200,"version":"1.0.7"}
```

この応答は `fields` で絞ってある。絞らない応答の `data` の要素が持つキーの一覧は次のとおり。2026-12-12 に次のコマンドで取得した。`<user>`・`<device>` は実在の端末で、値は載せない。

```sh
curl -sS -G "$OWNTRACKS_RECORDER_URL/api/0/locations" --data-urlencode 'user=<user>' --data-urlencode 'device=<device>' --data-urlencode "from=$(date -u -d '24 hours ago' +%Y-%m-%dT%H:%M:%S)" | jq -c '[.data[] | keys] | add | unique'
```

```json
["_id","_type","acc","alt","batt","bs","cog","conn","created_at","disptst","ghash","inregions","isolocal","isorcv","isotst","lat","lon","m","qos","retained","source","t","tid","tst","tzname","vac","vel"]
```

要素ごとに持つキーは異なる。この一覧は 24 時間分の要素のキーを合わせたものである。

## エラー時の応答

`from` に epoch 秒を渡した履歴の取得で、2026-12-12 に次の `curl` で取得した。user と device は存在しない作り物の `alice`・`phone` で、`from` には 2026-12-12 0 時 (UTC) の epoch 秒 `1797033600` を渡した。ヘッダは状態行と本文だけを載せ、ほかのヘッダは省略した。Recorder は HTTP 416 で、JSON でない本文を返す。

```sh
curl -sS -i -G "$OWNTRACKS_RECORDER_URL/api/0/locations" --data-urlencode 'user=alice' --data-urlencode 'device=phone' --data-urlencode 'from=1797033600'
```

```text
HTTP/2 416

impossible date/time ranges
```

本文が JSON でないので、そのまま `jq` に渡すと `jq` がエラーで終わる。
