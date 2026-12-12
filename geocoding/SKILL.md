---
name: geocoding
description: >-
  座標 (緯度・経度) から日本語の町名と市区町村名を引く逆引きと、地名から座標の候補を引く順引きの手順。手段は Nominatim (OpenStreetMap) で、順引きで 0 件のときだけ国土地理院 AddressSearch を予備に引く。結果をキャッシュする。「ここはどこ」「この座標の地名は」「何区何町か」「〇〇の座標は」「〇〇の緯度経度を知りたい」と聞かれたときや、座標を地名で言い表す前、地名から地図上の位置を決める前に使う。住所の正規化、多数の地名の一括変換、道路・線路の判定には使わない (道路・線路は `gsi`)。入力は逆引きなら緯度・経度、順引きなら地名。
---

# 座標と地名

座標から日本語の町名と市区町村名を引く逆引きと、地名から座標の候補を引く順引きの手順を置く。手段は Nominatim (OpenStreetMap の公開サーバ) で、結果をローカルにキャッシュする。順引きは Nominatim が 0 件のときだけ国土地理院 AddressSearch を予備に引く。座標を地名で言い表す前と、地名を聞かれたとき、地名から座標を決めるときに読む。

**使う前に利用ポリシーを読む: https://operations.osmfoundation.org/policies/nominatim/**

- 要求は 1 秒に 1 回まで。
- 結果のキャッシュは必須。同じ座標・同じ地名を繰り返し問い合わせない。
- 格子状に座標を並べて引く、地名を列挙して引くといった系統的な問い合わせ (一括の逆引き・順引き) は禁止。
- 1 日を超えて動く定期的な要求は 1 分に 4 件までとする。決まった間隔で呼ぶ仕組みに組み込む前に、ポリシーに照らして続けてよいかを確かめる。
- データは OpenStreetMap の著作物で、ODbL の下にある。出典の添え方は「読み方」にある。

前提は次のとおり。

- `curl` と `jq` が使える。
- 環境変数 `NOMINATIM_USER_AGENT`: 要求に付ける User-Agent。任意。無ければ `ansanloms-skills-geocoding (+https://github.com/ansanloms/skills)` を使う。
  - 既定の値は、この手順を使う全員が共有する。誰かの使い方で遮断されると、全員が引けなくなる。
  - 頻繁に引くなら、自分のアプリケーションを識別できる値を設定する。例は `my-app/1.0 (contact: you@example.com)`。
- 環境変数 `NOMINATIM_CACHE_DIR`: キャッシュを置くディレクトリ。任意。無ければ `${XDG_CACHE_HOME:-$HOME/.cache}/nominatim` を使う。逆引きは `reverse.jsonl`、順引きは `search.jsonl` に書く。

## 座標から地名 (逆引き)

入力は次のとおり。

- `<緯度>`・`<経度>`: 引く位置 (10 進の度)。

```sh
bash <<'EOF'
set -eu
lat='<緯度>' lon='<経度>'
ua="${NOMINATIM_USER_AGENT:-ansanloms-skills-geocoding (+https://github.com/ansanloms/skills)}"
lat=$(jq -nr --argjson v "$lat" '$v * 1000 | round / 1000')
lon=$(jq -nr --argjson v "$lon" '$v * 1000 | round / 1000')
key="$lat,$lon,14,ja"
dir="${NOMINATIM_CACHE_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/nominatim}"
mkdir -p "$dir"
cache="$dir/reverse.jsonl"
touch "$cache"
now=$(date +%s)
out='{town: (.address | .quarter // .neighbourhood // .hamlet // null),
      ward: (.address.suburb // null),
      city: (.address | .city // .town // .village // .county // null),
      display_name}'
hit=$(jq -c --arg k "$key" --argjson now "$now" 'select(.key == $k and $now - .at <= 2592000) | .res' "$cache" | tail -n 1)
if [ -n "$hit" ]; then
  printf '%s' "$hit" | jq -c "$out + {cached: true}"
else
  res=$(curl -sS -f -G 'https://nominatim.openstreetmap.org/reverse' \
    -A "$ua" \
    --data-urlencode format=jsonv2 --data-urlencode zoom=14 --data-urlencode accept-language=ja \
    --data-urlencode "lat=$lat" --data-urlencode "lon=$lon")
  if printf '%s' "$res" | jq -e 'has("error")' >/dev/null; then
    printf '%s\n' "$res" >&2
    exit 1
  fi
  printf '%s' "$res" | jq -c --arg k "$key" --argjson at "$now" '{key: $k, at: $at, res: .}' >> "$cache"
  printf '%s' "$res" | jq -c "$out + {cached: false}"
  sleep 1
fi
EOF
```

コマンドがやっていること。

- 座標を小数 3 桁 (およそ 100 m) に丸める。丸めた座標を、キャッシュのキーにも問い合わせにも使う。キーは丸めた緯度・経度・`zoom`・言語である。
- キャッシュ (`reverse.jsonl`、1 行 1 件の JSON) にキーが当たり、取得から 30 日以内なら、要求を送らずにその結果を返す。
- 外れたら 1 回だけ要求を送る。成功した応答を 1 行足してから返す。HTTP エラーと、応答に `error` があるものはキャッシュしない。
- キャッシュには応答をそのまま入れる。町名と市区町村名を取り出す式は、返すときに当てる。
- 要求を送ったあとは 1 秒待つ。

東京駅付近 (`lat=35.681236`、`lon=139.767125`) の出力は次のとおり。応答の全体と、失敗の扱いは [references/responses.md](./references/responses.md) にある。式を書き換えるときと、応答が想定と違うときに読む。

```json
{"town":"丸の内","ward":null,"city":"千代田区","display_name":"丸の内一丁目, 丸の内, 千代田区, 東京, 100-0005, 日本","cached":false}
```

出力の項目。

- `town`: 町名。`address` の `quarter`、`neighbourhood`、`hamlet` の順で最初にあるもの。取れなければ `null`。東京駅付近は丁目を含む `neighbourhood` (丸の内一丁目) より `quarter` (丸の内) を採る。
- `ward`: 政令指定都市の区。`address` の `suburb`。無ければ `null`。大阪駅付近では `北区` が入り、`city` は `大阪市` になる。東京 23 区の区は `city` に入り、`ward` は `null` になる。
- `city`: 市区町村名。`address` の `city`、`town`、`village`、`county` の順で最初にあるもの。取れなければ `null`。
- `display_name`: 住所を 1 行にしたもの。
- `cached`: `true` ならキャッシュから返した (要求を送っていない)。`false` なら今回要求を送った。

### 読み方 (逆引き)

- `town` が `null` のときは、町名が取れなかったと答える。`city` も `null` なら、地名が取れなかったと答える。名前を推測で補わない。
  - 海上では、最寄りの市区町村だけが返ることがある (東京湾の沖では `city` だけが入り、`town` は `null` になる)。この `city` は座標がある場所ではなく、近くの自治体である。海上と分かっているなら、その旨を添える。
- 失敗 (応答に `error` がある、HTTP エラー) のときは、標準エラーに応答を出して終わる。同じ座標を送り直さない。座標を変えて引き直すのは 1 回までにし、それも失敗したら、引けなかったと答えて止める。理由: 失敗の直後に要求を重ねると、利用ポリシーの上限に触れる。
- 同じ座標を繰り返し引かない。丸めた座標が同じなら、キャッシュが返す。近い 2 点でも、丸めの境目をまたぐとキーが別になり、要求を 1 回ずつ送る。キャッシュが無い環境 (書き込めない場所) では、先に引いた結果を使い回す。
- 出力の 1 件はおよそ 100 m の範囲を代表する。番地や建物は言わない。
- 答えには出典として「OpenStreetMap」を添える。地名を表に出す先 (通知・画面・ログの公開) にも同じ出典を付ける。

## 地名から座標 (順引き)

入力は次のとおり。

- `<地名>`: 引く地名・駅名・施設名・住所。日本国内に限る。

```sh
bash <<'EOF'
set -eu
q='<地名>'
ua="${NOMINATIM_USER_AGENT:-ansanloms-skills-geocoding (+https://github.com/ansanloms/skills)}"
key="$q,jp,5,ja"
dir="${NOMINATIM_CACHE_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/nominatim}"
mkdir -p "$dir"
cache="$dir/search.jsonl"
touch "$cache"
now=$(date +%s)
out='def out: if .source == "nominatim"
  then .res | map({name, display_name, lat: (.lat | tonumber), lon: (.lon | tonumber), category, type, addresstype})
  else .res[:5] | map({title: .properties.title, lat: .geometry.coordinates[1], lon: .geometry.coordinates[0]})
  end;'
hit=$(jq -c --arg k "$key" --argjson now "$now" 'select(.key == $k and $now - .at <= 2592000)' "$cache" | tail -n 1)
if [ -n "$hit" ]; then
  printf '%s' "$hit" | jq -c "$out"' {source, cached: true, results: out}'
else
  source=nominatim
  res=$(curl -sS -f -G 'https://nominatim.openstreetmap.org/search' \
    -A "$ua" \
    --data-urlencode format=jsonv2 --data-urlencode limit=5 --data-urlencode countrycodes=jp \
    --data-urlencode accept-language=ja --data-urlencode addressdetails=1 \
    --data-urlencode "q=$q")
  sleep 1
  if [ "$(printf '%s' "$res" | jq 'length')" = 0 ]; then
    source=gsi
    res=$(curl -sS -f -G --max-time 10 'https://msearch.gsi.go.jp/address-search/AddressSearch' \
      --data-urlencode "q=$q" || true)
    if ! printf '%s' "$res" | jq -e 'type == "array"' >/dev/null 2>&1; then
      echo '予備 (国土地理院 AddressSearch) が応答しない' >&2
      res='[]'
    fi
  fi
  if [ "$(printf '%s' "$res" | jq 'length')" != 0 ]; then
    printf '%s' "$res" | jq -c --arg k "$key" --argjson at "$now" --arg s "$source" '{key: $k, at: $at, source: $s, res: .}' >> "$cache"
  fi
  jq -nc --arg s "$source" --argjson res "$res" "$out"' {source: $s, res: $res} | {source, cached: false, results: out}'
fi
EOF
```

コマンドがやっていること。

- 検索の語 (`q`)・国 (`jp`)・件数 (5)・言語 (`ja`) をキャッシュのキーにする。キャッシュ (`search.jsonl`、1 行 1 件の JSON) にキーが当たり、取得から 30 日以内なら、要求を送らずにその結果を返す。
- 外れたら Nominatim の Search へ 1 回だけ要求を送る。最大 5 件の候補が返る。要求を送ったあとは 1 秒待つ。
- Nominatim が 0 件のときだけ、国土地理院 AddressSearch を 1 回引く。応答は先頭 5 件に絞って返す。
- 候補が 1 件以上あれば、出所 (`source`) と応答をそのまま 1 行足してから返す。0 件の結果はキャッシュしない。理由: 0 件は一時的な不調と区別できず、30 日間引き直せなくなる。
- AddressSearch が失敗・タイムアウトしたときは、エラーで止めず、標準エラーに「予備 (国土地理院 AddressSearch) が応答しない」と出して、候補 0 件として終える。Nominatim の失敗 (HTTP エラー) は、逆引きと同じく標準エラーに出して終わる。

府中駅 (`<地名>` に `府中駅`) の出力は次のとおり。候補が複数あり、東京都と京都府の同名の駅が並ぶ。応答の全体と、0 件・失敗の扱いは [references/responses.md](./references/responses.md) の「順引き」の節にある。式を書き換えるときと、応答が想定と違うときに読む。

```json
{"source":"nominatim","cached":false,"results":[{"name":"府中駅","display_name":"府中駅, 桜通り, 寿町一丁目, 八幡町, 府中市, 東京, 183-0056, 日本","lat":35.6718689,"lon":139.4800375,"category":"highway","type":"bus_stop","addresstype":"highway"},{"name":"府中駅","display_name":"府中駅, 桜通り, 寿町一丁目, 八幡町, 府中市, 東京, 183-0056, 日本","lat":35.6723382,"lon":139.4802363,"category":"amenity","type":"bus_station","addresstype":"amenity"},{"name":"府中駅","display_name":"府中駅, 笠松成合山ウオーキングロード, 大垣, 宮津市, 京都府, 629-2242, 日本","lat":35.5832501,"lon":135.1953426,"category":"building","type":"train_station","addresstype":"building"}]}
```

Nominatim が 0 件で、予備が答えた場合 (`<地名>` に `東京都新宿区西新宿2-8-1`) は次のとおり。

```json
{"source":"gsi","cached":false,"results":[{"title":"東京都新宿区西新宿二丁目８番","lat":35.689629,"lon":139.691772}]}
```

出力の項目。

- `source`: `nominatim` なら Nominatim の結果、`gsi` なら Nominatim が 0 件で国土地理院 AddressSearch の結果。
- `results`: 候補の配列。0 件なら空配列。
  - `source` が `nominatim` の候補: `name` (名前)、`display_name` (住所を 1 行にしたもの)、`lat`・`lon` (10 進の度)。`category`・`type`・`addresstype` は OpenStreetMap での種別。
  - `source` が `gsi` の候補: `title` (地名・住所)、`lat`・`lon`。AddressSearch の応答の座標は `[経度, 緯度]` の順なので、出力で `lat`・`lon` に直している。
- `cached`: `true` ならキャッシュから返した (要求を送っていない)。`false` なら今回要求を送った。

### 読み方 (順引き)

- 先頭の候補を機械的に採らない。同じ名前の地名・駅が各地にあり (「府中駅」は東京都と京都府にある)、目的の場所が後ろに来ることがある。`display_name` (`gsi` なら `title`) の都道府県・市区町村を依頼の文脈と照らして選ぶ。決められなければ、候補を並べて利用者に確認する。
- `category`・`type` が目的の対象でない候補がある。東京駅では改札外の通路が返り、府中駅 (東京都) では鉄道駅でなくバス停・バスターミナルが返る。駅や施設の本体を探すときは `type` を見て選ぶ。
  - 目的の種別は、駅なら `station`・`train_station` 等である。目的の種別の候補が無く、名前が一致する別の種別 (出入口・通路・バス停等) だけが返ったときは、まず対象の本体は候補に無いと答える。そのうえで、返った候補を「付近の点」として `type` を添えて並べてよい。
  - 複数の候補から平均や概算の座標を作らない。作った座標はどの対象の位置でもない。1 点だけ挙げるなら、返った候補の 1 件をそのまま挙げ、どの候補かを示す。
  - 候補どうしが別の市区町村にあるときは、付近の点としてまとめず、同名の扱い (上) に従って並べて確かめる。
- 座標は見つけた対象の代表点である。番地や建物の位置とは言わない。
- `source` が `gsi` のときは、`results` の `title` を見て依頼と合うか確かめる。AddressSearch は仕様と利用条件が公開されておらず、予告なく変わりうる。応答が想定と違うときは、その結果で答えず、使えなかったと伝える。
- `results` が空なら、見つからなかったと答える。座標を推測で補わない。語を変えて (表記の揺れ・市区町村名の追加) 引き直すのは 1 回までにし、それも空なら止める。理由: 空の結果の直後に要求を重ねると、利用ポリシーの上限に触れる。
- 目的の種別の候補が無いときに語を足して引き直す (`東京都府中市 府中駅` 等) のも、上の 1 回に数える。
- 答えには出典を添える。`source` が `nominatim` なら「OpenStreetMap」、`gsi` なら「国土地理院」。AddressSearch の出典の書式は未確認。地名を表に出す先 (通知・画面・ログの公開) にも同じ出典を付ける。
