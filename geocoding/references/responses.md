# 応答の実物

SKILL.md の手順が `curl` で受ける応答 (`jq` を通す前の JSON)。式を書き換えるときと、応答が想定と違うときに読む。応答ヘッダは載せない。

逆引きの応答は SKILL.md の手順の `curl` と同じ引数 (`format=jsonv2`、`zoom=14`、`accept-language=ja`) で、座標は小数 3 桁に丸めている。順引きの応答は「順引き」の節にある。

## 成功: 東京駅付近

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja --data-urlencode lat=35.681 --data-urlencode lon=139.767
```

```json
{"place_id":264715175,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"relation","osm_id":3544421,"lat":"35.6815600","lon":"139.7672010","category":"boundary","type":"administrative","place_rank":22,"importance":0.10675260166323336,"addresstype":"neighbourhood","name":"丸の内一丁目","display_name":"丸の内一丁目, 丸の内, 千代田区, 東京, 100-0005, 日本","address":{"neighbourhood":"丸の内一丁目","quarter":"丸の内","city":"千代田区","ISO3166-2-lvl4":"JP-13","postcode":"100-0005","country":"日本","country_code":"jp"},"boundingbox":["35.6771998","35.6857348","139.7602293","139.7707168"]}
```

- `address` に `quarter` (丸の内) と `neighbourhood` (丸の内一丁目) の両方がある。町名には `quarter` を採る。
- 市区町村は `city` (千代田区)。

## 成功: 郊外 (高尾山口駅付近)

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja --data-urlencode lat=35.632 --data-urlencode lon=139.27
```

```json
{"place_id":265854907,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"node","osm_id":7807704253,"lat":"35.6420823","lon":"139.2731188","category":"place","type":"hamlet","place_rank":20,"importance":0.13341926832990003,"addresstype":"hamlet","name":"西浅川町","display_name":"西浅川町, 八王子市, 東京, 193-0844, 日本","address":{"hamlet":"西浅川町","city":"八王子市","ISO3166-2-lvl4":"JP-13","postcode":"193-0844","country":"日本","country_code":"jp"},"boundingbox":["35.6220823","35.6620823","139.2531188","139.2931188"]}
```

- 町名のキーは `hamlet` (西浅川町) で、`quarter`・`neighbourhood`・`suburb` は無い。市区町村は `city` (八王子市)。

## 成功: 政令指定都市 (大阪駅付近)

SKILL.md の手順を `lat=34.70248`・`lon=135.49593` で流したときの応答である。丸めた座標は `34.702`・`135.496` である。キャッシュに入った応答から `address` だけを次のコマンドで取り出して載せる。

```sh
jq -c 'select(.key == "34.702,135.496,14,ja") | .res.address' "${NOMINATIM_CACHE_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/nominatim}/reverse.jsonl"
```

```json
{"neighbourhood":"梅田三丁目","suburb":"北区","city":"大阪市","province":"大阪府","ISO3166-2-lvl4":"JP-27","postcode":"530-8558","country":"日本","country_code":"jp"}
```

- 区は `suburb` (北区) に入り、`city` は市 (大阪市) である。手順の出力は `ward` に `suburb` を出す。
- `quarter` は無く、町名は `neighbourhood` (梅田三丁目) になる。

## 成功だが町名が無い: 海上

東京湾の沖では、エラーにはならず、最寄りの市区町村が返る。

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja --data-urlencode lat=35.45 --data-urlencode lon=139.85
```

```json
{"place_id":264282638,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"relation","osm_id":2679921,"lat":"35.3810808","lon":"139.9247334","category":"boundary","type":"administrative","place_rank":16,"importance":0.5152961746380237,"addresstype":"city","name":"木更津市","display_name":"木更津市, 千葉県, 日本","address":{"city":"木更津市","province":"千葉県","ISO3166-2-lvl4":"JP-12","country":"日本","country_code":"jp"},"boundingbox":["35.3126860","35.5212459","139.8058862","140.1297430"]}
```

- 町名のキーが無く、`address` は `city` (木更津市) と `province` だけである。手順の出力は `town` が `null` になる。
- `lat`・`lon` が引いた座標から離れている (応答は 35.381、139.925)。応答の座標は見つけた対象の代表点である。

## 失敗

失敗の応答の実物は無い。公式ドキュメントの Reverse の「Endpoint」節 (https://nominatim.org/release-docs/latest/api/Reverse/) の記述を引く。

> The API returns exactly one result or an error when the coordinate is in an area with no OSM data coverage.

エラーの JSON の形はドキュメントのこの節に載っていない。SKILL.md の手順は、応答にキー `error` があれば失敗として扱い、キャッシュしない。HTTP エラーは `curl -f` が検出する。

## 順引き

SKILL.md の「地名から座標 (順引き)」の手順で受ける応答。Nominatim は `format=jsonv2`、`limit=5`、`countrycodes=jp`、`accept-language=ja`、`addressdetails=1` で引いた。

### Nominatim の成功: 東京駅

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/search' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode limit=5 --data-urlencode countrycodes=jp --data-urlencode accept-language=ja --data-urlencode addressdetails=1 --data-urlencode 'q=東京駅'
```

応答は配列で、候補は 5 件返った。次は先頭の 2 件だけを載せ、残りの 3 件は省いた。

```json
[{"place_id":265483880,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"way","osm_id":1358968604,"lat":"35.6824664","lon":"139.7654730","category":"highway","type":"footway","place_rank":27,"importance":0.04008593499656671,"addresstype":"road","name":"東京駅(改札外)","display_name":"東京駅(改札外), 丸の内一丁目, 丸の内, 千代田区, 東京, 100-0005, 日本","address":{"road":"東京駅(改札外)","neighbourhood":"丸の内一丁目","quarter":"丸の内","city":"千代田区","ISO3166-2-lvl4":"JP-13","postcode":"100-0005","country":"日本","country_code":"jp"},"boundingbox":["35.6824248","35.6825913","139.7649654","139.7660684"]},{"place_id":263255397,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"way","osm_id":1382793930,"lat":"35.6823129","lon":"139.7672958","category":"highway","type":"footway","place_rank":27,"importance":0.04008593499656671,"addresstype":"road","name":"東京駅;グランスタ地下北口","display_name":"東京駅;グランスタ地下北口, 丸の内一丁目, 丸の内, 千代田区, 東京, 100-0005, 日本","address":{"road":"東京駅;グランスタ地下北口","neighbourhood":"丸の内一丁目","quarter":"丸の内","city":"千代田区","ISO3166-2-lvl4":"JP-13","postcode":"100-0005","country":"日本","country_code":"jp"},"boundingbox":["35.6822475","35.6823783","139.7672735","139.7673184"]}]
```

- `lat`・`lon` は文字列である。手順の出力は数値に直す。
- 5 件とも `category` は `highway` (改札外の通路・階段) で、鉄道駅の本体 (`railway`) は返らなかった。`importance` は 5 件とも同じ値である。
- 先頭が目的の対象とは限らない。同名が複数ある例は、SKILL.md の府中駅の出力にある。

### Nominatim の 0 件

存在しない語 (`ほげふがぴよ町`) で引くと、HTTP 200 で空の配列が返る。`error` のキーは無い。

```json
[]
```

### AddressSearch の成功: 東京都新宿区西新宿2-8-1

Nominatim が 0 件だった語で引いた応答である。

```sh
curl -sS -f -G 'https://msearch.gsi.go.jp/address-search/AddressSearch' --data-urlencode 'q=東京都新宿区西新宿2-8-1'
```

```json
[{"geometry":{"coordinates":[139.691772,35.689629],"type":"Point"},"type":"Feature","properties":{"addressCode":"","title":"東京都新宿区西新宿二丁目８番"}}]
```

- `geometry.coordinates` は `[経度, 緯度]` の順である。手順の出力は `lat`・`lon` に直す。
- 入力の番地 (`1`) は応答の `title` に残らず、丁目と番までに丸められている。

### AddressSearch の 0 件

存在しない語 (`ほげふがぴよ町`) で引くと、HTTP 200 で空の配列が返る。

```json
[]
```

### 失敗

失敗の応答の実物は無い。

- Nominatim の Search: 公式ドキュメント (https://nominatim.org/release-docs/latest/api/Search/) に、0 件とエラーの JSON の形の記載は無い。HTTP エラーは `curl -f` が検出して手順を終える。
- AddressSearch: 失敗・タイムアウトの形は未確認。手順は、応答が配列でなければ「応答しない」と標準エラーに出し、候補 0 件として終える。
