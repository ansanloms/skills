---
name: geocoding
description: >-
  座標 (緯度・経度) から日本語の町名と市区町村名を引く手順。手段は Nominatim (OpenStreetMap) で、結果をキャッシュする。「ここはどこ」「この座標の地名は」「町名を知りたい」「何区何町か」と聞かれたときや、座標を地名で言い表す前に使う。扱うのは座標から地名への逆引きだけで、地名から座標を引くことは扱わない。入力は緯度・経度。
---

# 座標から地名

座標から日本語の町名と市区町村名を引く手順を置く。手段は Nominatim (OpenStreetMap の公開サーバ) で、結果をローカルにキャッシュする。座標を地名で言い表す前と、地名を聞かれたときに読む。地名から座標を引くことは扱わない。

**使う前に利用ポリシーを読む: https://operations.osmfoundation.org/policies/nominatim/**

- 要求は 1 秒に 1 回まで。
- 結果のキャッシュは必須。同じ座標を繰り返し問い合わせない。
- 格子状に座標を並べて引くような系統的な問い合わせ (一括の逆引き) は禁止。
- 定期的な要求は推奨されない。決まった間隔で呼ぶ仕組みに組み込む前に、ポリシーに照らして続けてよいかを確かめる。
- データは OpenStreetMap の著作物で、ODbL の下にある。出典の添え方は「読み方」にある。

前提は次のとおり。

- `curl` と `jq` が使える。
- 環境変数 `NOMINATIM_USER_AGENT`: 要求に付ける User-Agent。任意。無ければ `ansanloms-skills-geocoding (+https://github.com/ansanloms/skills)` を使う。
  - 既定の値は、この手順を使う全員が共有する。誰かの使い方で遮断されると、全員が引けなくなる。
  - 頻繁に引くなら、自分のアプリケーションを識別できる値を設定する。例は `my-app/1.0 (contact: you@example.com)`。
- 環境変数 `NOMINATIM_CACHE_DIR`: キャッシュを置くディレクトリ。任意。無ければ `${XDG_CACHE_HOME:-$HOME/.cache}/nominatim` を使う。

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

## 読み方

- `town` が `null` のときは、町名が取れなかったと答える。`city` も `null` なら、地名が取れなかったと答える。名前を推測で補わない。
  - 海上では、最寄りの市区町村だけが返ることがある (東京湾の沖では `city` だけが入り、`town` は `null` になる)。この `city` は座標がある場所ではなく、近くの自治体である。海上と分かっているなら、その旨を添える。
- 失敗 (応答に `error` がある、HTTP エラー) のときは、標準エラーに応答を出して終わる。同じ座標を送り直さない。座標を変えて引き直すのは 1 回までにし、それも失敗したら、引けなかったと答えて止める。理由: 失敗の直後に要求を重ねると、利用ポリシーの上限に触れる。
- 同じ座標を繰り返し引かない。丸めた座標が同じなら、キャッシュが返す。近い 2 点でも、丸めの境目をまたぐとキーが別になり、要求を 1 回ずつ送る。キャッシュが無い環境 (書き込めない場所) では、先に引いた結果を使い回す。
- 出力の 1 件はおよそ 100 m の範囲を代表する。番地や建物は言わない。
- 答えには出典として「OpenStreetMap」を添える。地名を表に出す先 (通知・画面・ログの公開) にも同じ出典を付ける。
