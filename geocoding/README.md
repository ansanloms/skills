# geocoding

座標 (緯度・経度) から日本語の町名と市区町村名を引く逆引きと、地名から座標の候補を引く順引きの skill。手段は Nominatim (OpenStreetMap) で、順引きで 0 件のときだけ国土地理院 AddressSearch を予備に引く。結果をキャッシュする。

## できること

- 逆引き: 緯度・経度から、日本語の町名と市区町村名を引く。座標を小数 3 桁に丸めて、結果を 30 日間キャッシュする。同じ座標は要求を送らずに返す。
- 順引き: 地名・駅名・施設名・住所から、座標の候補を最大 5 件引く。同名が各地にあるので、候補を依頼の文脈と照らして選ぶ。Nominatim が 0 件のときだけ AddressSearch を引く。結果は 30 日間キャッシュし、0 件の結果はキャッシュしない。

## 対象外

住所の正規化、多数の地名の一括変換、道路・線路の判定は扱わない。道路・線路は `gsi` を使う。

## 発動する場面

「ここはどこ」「この座標の地名は」「町名を知りたい」「〇〇の座標は」と聞かれたとき。座標を地名で言い表す前と、地名から地図上の位置を決める前。

## 必要な環境変数

- `NOMINATIM_USER_AGENT` (任意): 要求に付ける User-Agent。無ければ `ansanloms-skills-geocoding (+https://github.com/ansanloms/skills)`。頻繁に引くなら、自分のアプリケーションを識別できる値を設定する。
- `NOMINATIM_CACHE_DIR` (任意): キャッシュを置くディレクトリ。無ければ `${XDG_CACHE_HOME:-$HOME/.cache}/nominatim`。逆引きは `reverse.jsonl`、順引きは `search.jsonl` に書く。

## 利用条件

[Nominatim の利用ポリシー](https://operations.osmfoundation.org/policies/nominatim/) に従う。要求は 1 秒に 1 回まで、結果のキャッシュは必須で、系統的な問い合わせ (座標・地名の列挙を含む) は禁止。1 日を超えて動く定期的な要求は 1 分に 4 件まで。データは OpenStreetMap の著作物 (ODbL) で、答えに出典を添える。

予備に引く国土地理院 AddressSearch は、仕様と利用条件が公開されておらず、予告なく変わりうる。出典は「国土地理院」と添える (書式は未確認)。

詳細は [SKILL.md](./SKILL.md) を参照。
