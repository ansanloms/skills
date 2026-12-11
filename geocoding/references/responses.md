# 応答の実物

SKILL.md の手順が `curl` で受ける応答 (`jq` を通す前の JSON)。式を書き換えるときと、応答が想定と違うときに読む。応答ヘッダは載せない。

どの応答でも、SKILL.md の手順の `curl` と同じ引数 (`format=jsonv2`、`zoom=14`、`accept-language=ja`) で、座標は小数 3 桁に丸めている。

## 成功: 東京駅付近

2026-12-12 に取得した。

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja --data-urlencode lat=35.681 --data-urlencode lon=139.767
```

```json
{"place_id":264715175,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"relation","osm_id":3544421,"lat":"35.6815600","lon":"139.7672010","category":"boundary","type":"administrative","place_rank":22,"importance":0.10675260166323336,"addresstype":"neighbourhood","name":"丸の内一丁目","display_name":"丸の内一丁目, 丸の内, 千代田区, 東京, 100-0005, 日本","address":{"neighbourhood":"丸の内一丁目","quarter":"丸の内","city":"千代田区","ISO3166-2-lvl4":"JP-13","postcode":"100-0005","country":"日本","country_code":"jp"},"boundingbox":["35.6771998","35.6857348","139.7602293","139.7707168"]}
```

- `address` に `quarter` (丸の内) と `neighbourhood` (丸の内一丁目) の両方がある。町名には `quarter` を採る。
- 市区町村は `city` (千代田区)。

## 成功: 郊外 (高尾山口駅付近)

2026-12-12 に取得した。

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja --data-urlencode lat=35.632 --data-urlencode lon=139.27
```

```json
{"place_id":265854907,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"node","osm_id":7807704253,"lat":"35.6420823","lon":"139.2731188","category":"place","type":"hamlet","place_rank":20,"importance":0.13341926832990003,"addresstype":"hamlet","name":"西浅川町","display_name":"西浅川町, 八王子市, 東京, 193-0844, 日本","address":{"hamlet":"西浅川町","city":"八王子市","ISO3166-2-lvl4":"JP-13","postcode":"193-0844","country":"日本","country_code":"jp"},"boundingbox":["35.6220823","35.6620823","139.2531188","139.2931188"]}
```

- 町名のキーは `hamlet` (西浅川町) で、`quarter`・`neighbourhood`・`suburb` は無い。市区町村は `city` (八王子市)。

## 成功: 政令指定都市 (大阪駅付近)

2026-12-12 に、SKILL.md の手順を `lat=34.70248`・`lon=135.49593` で流して取得した。丸めた座標は `34.702`・`135.496` である。キャッシュに入った応答から `address` だけを次のコマンドで取り出して載せる。

```sh
jq -c 'select(.key == "34.702,135.496,14,ja") | .res.address' "${NOMINATIM_CACHE_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/geocoding}/reverse.jsonl"
```

```json
{"neighbourhood":"梅田三丁目","suburb":"北区","city":"大阪市","province":"大阪府","ISO3166-2-lvl4":"JP-27","postcode":"530-8558","country":"日本","country_code":"jp"}
```

- 区は `suburb` (北区) に入り、`city` は市 (大阪市) である。手順の出力は `ward` に `suburb` を出す。
- `quarter` は無く、町名は `neighbourhood` (梅田三丁目) になる。

## 成功だが町名が無い: 海上

2026-12-12 に取得した。東京湾の沖で、エラーにはならず、最寄りの市区町村が返った。

```sh
curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' -A "$NOMINATIM_USER_AGENT" --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja --data-urlencode lat=35.45 --data-urlencode lon=139.85
```

```json
{"place_id":264282638,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"relation","osm_id":2679921,"lat":"35.3810808","lon":"139.9247334","category":"boundary","type":"administrative","place_rank":16,"importance":0.5152961746380237,"addresstype":"city","name":"木更津市","display_name":"木更津市, 千葉県, 日本","address":{"city":"木更津市","province":"千葉県","ISO3166-2-lvl4":"JP-12","country":"日本","country_code":"jp"},"boundingbox":["35.3126860","35.5212459","139.8058862","140.1297430"]}
```

- 町名のキーが無く、`address` は `city` (木更津市) と `province` だけである。手順の出力は `town` が `null` になる。
- `lat`・`lon` が引いた座標から離れている (応答は 35.381、139.925)。応答の座標は見つけた対象の代表点である。

## 失敗

失敗の応答は実測していない。利用ポリシーが送ってよい要求を絞っており、エラーになる座標を探して試すと、要求が増えるためである。公式ドキュメントの Reverse の「Endpoint」節 (https://nominatim.org/release-docs/latest/api/Reverse/、2026-12-12 に参照) の記述を引く。

> The API returns exactly one result or an error when the coordinate is in an area with no OSM data coverage.

エラーの JSON の形はドキュメントのこの節に載っていない。SKILL.md の手順は、応答にキー `error` があれば失敗として扱い、キャッシュしない。HTTP エラーは `curl -f` が検出する。
