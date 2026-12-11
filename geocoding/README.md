# geocoding

座標 (緯度・経度) から日本語の町名と市区町村名を引く skill。手段は Nominatim (OpenStreetMap) で、結果をキャッシュする。

## できること

緯度・経度から、日本語の町名と市区町村名を引く。座標を小数 3 桁に丸めて、結果を 30 日間キャッシュする。同じ座標は要求を送らずに返す。

## 対象外

地名から座標を引くこと (順ジオコーディング) と、住所の検索は扱わない。

## 発動する場面

「ここはどこ」「この座標の地名は」「町名を知りたい」と聞かれたとき。座標を地名で言い表す前。

## 必要な環境変数

- `NOMINATIM_USER_AGENT` (任意): 要求に付ける User-Agent。無ければ `ansanloms-skills-geocoding (+https://github.com/ansanloms/skills)`。頻繁に引くなら、自分のアプリケーションを識別できる値を設定する。
- `NOMINATIM_CACHE_DIR` (任意): キャッシュを置くディレクトリ。無ければ `${XDG_CACHE_HOME:-$HOME/.cache}/nominatim`。

## 利用条件

[Nominatim の利用ポリシー](https://operations.osmfoundation.org/policies/nominatim/) に従う。要求は 1 秒に 1 回まで、結果のキャッシュは必須で、系統的な問い合わせは禁止。データは OpenStreetMap の著作物 (ODbL) で、答えに出典を添える。

詳細は [SKILL.md](./SKILL.md) を参照。
