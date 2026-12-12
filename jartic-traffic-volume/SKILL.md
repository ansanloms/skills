---
name: jartic-traffic-volume
description: >-
  指定の道路・エリアの現在の交通量を JARTIC 交通量 API (国土交通省) から取得する手順。「国道◯号の今の交通量」「◯◯付近の混雑」など、特定の道路や地点の最新交通量を聞かれた際に使う。
  地名・道路名を国土地理院ジオコーディングで緯度経度へ変換し、WFS 2.0.0 GetFeature を BBOX と時間コードで叩く。対象は高速自動車国道と一般国道のみで、県道・市道は取得できない。API の呼び出しは交通量 API 利用規約への同意が前提で、同意が得られるまで呼ばない。
  将来の渋滞予測 (連休・行楽期・イベント) には使わない (jartic-traffic-jam-forecast を使う)。
---

# JARTIC 交通量取得

指定の道路・エリアの現在の交通量を取得する手順。実体は GeoServer の WFS 2.0.0 `GetFeature` であり、エンドポイントは 1 本のみ。

## 情報源

- OpenAPI 定義 (非公式): <https://github.com/ansanloms/jartic-open-traffic-openapi>
- エンドポイント: `https://api.jartic-open-traffic.org/geoserver`
- 国土地理院住所検索 API (無認証・無料): `https://msearch.gsi.go.jp/address-search/AddressSearch`
- 国土地理院逆ジオコーディング API (観測点座標→住所の確認用): `https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=<緯度>&lon=<経度>`
- 交通量 API 利用規約 (PDF、事前同意が必要): <https://www.jartic-open-traffic.org/xROAD%E4%BA%A4%E9%80%9A%E9%87%8FAPI%E6%A9%9F%E8%83%BD%E5%88%A9%E7%94%A8%E8%A6%8F%E7%B4%84v3.pdf>

## 全体フロー

0. 交通量 API 利用規約への同意を確認する (詳細は下記)。
1. 道路種別を判定する (高速自動車国道/一般国道)。
2. 位置を解決して BBOX (緯度経度範囲) を組む。
3. 時間コードと様式を決める。
4. `GetFeature` を叩く。
5. レスポンスを整形して交通量を読む。

- 手順 0 (同意確認) の運用: 同意確認は同一セッション内で 1 度行えば足りる。
  - 未確認または同意が不明な場合は「交通量 API 利用規約」(上記情報源) の所在を案内する。同意が得られるまで手順 1 以降 (API 呼び出しを含む) を実行しない。
  - 同一セッション内で同意済みと確認できた後は、そのセッション中は再確認しない。新しいセッションでは改めて確認する。

## 1. 道路種別の判定

API は常時観測点に紐づく道路種別でしか道路を区別しない。値は次の 2 種のみ。

| 道路種別       | 値  | 備考                                                                            |
| -------------- | --- | ------------------------------------------------------------------------------- |
| 高速自動車国道 | `1` | 観測点は全国で数十点と希薄。主要な高速道路の都市近郊は含まれにくい (下記注記)。 |
| 一般国道       | `3` | 全国に多数。通常はこちらで取得する。                                            |

- 県道・都道・市道・私道・農道は対象外であり、取得できない。ユーザの指定がこれらに当たる場合は取得不可と伝える。
- 道路名から高速か一般国道か判別できない場合はユーザに確認する。
- 高速自動車国道 (種別 1) の観測点は全国で約 60 点程度と極端に少なく、国土交通省直轄の一部区間に偏在する。東名・名神・東北道など NEXCO 管理の主要路線の都市近郊はほぼ含まれない。
  - 高速の特定地点を指定されても近傍に観測点が無く 0 件になるのが通常であり、その場合の打ち切り・確定の手順は「0 件・エラーの切り分け」を参照する。データが豊富なのは一般国道 (種別 3) の方である。

## 2. 位置の解決 (BBOX)

緯度経度・BBOX・常時観測点コードを直接渡された場合は、ジオコーディングを省略してそれを使う。地名や道路名しか無い場合は国土地理院でジオコーディングする。

```sh
curl -sS -G 'https://msearch.gsi.go.jp/address-search/AddressSearch' \
  --data-urlencode 'q=東京都千代田区丸の内'
```

- レスポンスは Feature の配列。`geometry.coordinates` は `[経度, 緯度]` の順 (緯度経度が逆なので注意)。`properties.title` が地名。
- 候補は先頭を機械的に採用しない。「横浜駅」のように同名地が各地にあり、目的地が配列の後方に来ることがある。
  - `title` を見て依頼の文脈 (都市・駅・路線) に最も合う候補を選ぶ。判別できなければユーザに確認する。
- インターチェンジ名・施設名 (例: 御殿場インター) は住所検索でヒットしないことがある。その場合は市区町村名など一般的な地名へ読み替えて再検索する。
- 得た点 (経度・緯度) を中心に BBOX を張る。JARTIC の観測点は疎であり、狭すぎる BBOX では 0 件になる。緯度経度 ±0.05 度 (おおむね数 km 四方) 程度の広めから始め、ヒットした観測点の座標を見て目的の道路上の点へ絞り込む。
- BBOX の書式は `BBOX(ジオメトリ, 最小経度, 最小緯度, 最大経度, 最大緯度, 'EPSG:4326')`。経度が先である。
  - 4 値は awk で計算する。理由: シェルの算術は小数を扱えず、計算に失敗して BBOX に空の値を渡すと要求が無効になる。送る前に 4 値が空でないことを確かめる。

    ```sh
    awk -v lon=139.767197 -v lat=35.681561 -v d=0.05 \
      'BEGIN{printf "%.6f,%.6f,%.6f,%.6f\n", lon-d, lat-d, lon+d, lat+d}'
    ```

    出力 (最小経度、最小緯度、最大経度、最大緯度) を `BBOX(ジオメトリ,<出力>,'EPSG:4326')` に入れる。`d` は半幅 (度) で、拡大の段では `0.10` `0.15` に替える。
- 広すぎる BBOX はペイロードサイズ超過エラーになる。狭めるか期間を絞る。
- 重要な限界として、レスポンスの各観測点は常時観測点コードと座標のみを持ち、道路名を含まない。
  - 返ってきた点が目的の道路上にあるかは座標から判断する (上記の逆ジオコーディング API で住所を引いて確認する)。逆ジオコーディングは町名までしか返さず、道路の同定は「町名 + 道路の通過ルート知識」による推定になる。
  - 提示は断定せず「観測点は◯◯付近にあり、国道◯号上とみられる」の形にする。複数点が返った場合は座標を添えて提示し、特定が難しければユーザに委ねる。
- ヒットが 1 点のみで目的地から数 km 離れている場合は、その点を最寄りとして採用してよいが、目的地からの距離を必ず明示する。より近い点の有無は別系統 (様式 3 の CCTV トラカン) を 1 回照会するにとどめ、無ければその点で確定する。この照会のパラメータは「0 件・エラーの切り分け」節の様式 3 照会の規定 (typeNames のみ変更、他は据え置き) に従う。

## 3. 時間コードと様式

「現在の交通量」は 5 分間交通量 (様式 1) を既定とする。

| 様式   | typeNames                       | 観測機器      | 集計単位     | 検索可能期間  |
| ------ | ------------------------------- | ------------- | ------------ | ------------- |
| 様式 1 | `t_travospublic_measure_5m`     | 常設トラカン  | 5 分間交通量 | 過去 1 か月分 |
| 様式 2 | `t_travospublic_measure_1h`     | 常設トラカン  | 1 時間交通量 | 過去 3 か月分 |
| 様式 3 | `t_travospublic_measure_5m_img` | CCTV トラカン | 5 分間交通量 | 過去 1 か月分 |
| 様式 4 | `t_travospublic_measure_1h_img` | CCTV トラカン | 1 時間交通量 | 過去 3 か月分 |

時間コードは `YYYYMMDDhhmm`。5 分値は分を 5 の倍数へ切り捨て、1 時間値は分を `00` へ切り捨てる。現在 (JST) を 5 分単位へ切り捨てた時間コードは次で得る。

```sh
TZ=Asia/Tokyo date +%Y%m%d%H%M | awk '{printf "%s%02d\n", substr($0,1,10), int(substr($0,11,2)/5)*5}'
```

- データには反映ラグが約 20 分あり、現在時刻の時間コードは 0 件になりやすい。
- 手順は「現在を丸めた時間コードで叩き、0 件なら 5 分ずつ (1 時間値なら 1 時間ずつ) 遡る」を基本とする。4 スロット (数え方は後述の「0 件・エラーの切り分け」参照) 遡っても 0 件なら、ラグではなく観測点不在を疑い BBOX を見直す。
- 1 時間値が必要なら様式 2 (`t_travospublic_measure_1h`) を使い、分を `00` へ切り捨てる。
- 最初の照会は上のコマンドで得た丸めた現在の時間コードそのもので行う (出力が `1035` なら `1035`)。1 つ前のスロットから始めない。理由: 最新のスロットを飛ばすと、取れたはずの最新値を取り逃す。
- 近畿地方整備局の管轄エリアの CCTV トラカンは、当面は様式 3 (5 分間交通量) のみ提供される。

## 4. リクエスト

`${TC}` は時間コード、`${minLon}` 〜 `${maxLat}` は BBOX、`道路種別=3` は一般国道の例 (高速は `1`)。

```sh
curl -sS -G 'https://api.jartic-open-traffic.org/geoserver' \
  --data-urlencode 'service=WFS' \
  --data-urlencode 'version=2.0.0' \
  --data-urlencode 'request=GetFeature' \
  --data-urlencode 'typeNames=t_travospublic_measure_5m' \
  --data-urlencode 'srsName=EPSG:4326' \
  --data-urlencode 'outputFormat=application/json' \
  --data-urlencode 'exceptions=application/json' \
  --data-urlencode "cql_filter=道路種別=3 AND 時間コード=${TC} AND BBOX(ジオメトリ,${minLon},${minLat},${maxLon},${maxLat},'EPSG:4326')" \
  -o /tmp/jartic-volume.json
```

- `-o /tmp/jartic-volume.json` でレスポンスを保存する。節 5 の `jq` はこのファイルを参照する。
- `service` `version` `request` `typeNames` `srsName` `outputFormat` は必須。`exceptions=application/json` を付けるとエラーも JSON で返る (未指定時は XML)。
- `cql_filter` は CQL 文字列。フィールド名と値を `道路種別=3` のように素で書く形式で動作する (OpenAPI 仕様書の `"道路種別"='3'` のクォート形式も有効)。
- 特定の観測点だけ取りたい場合は BBOX の代わりに `常時観測点コード=<コード>` を指定できる。このとき道路種別も不要になる。理由: コードで一意のため。
  - `<コード>` はプレースホルダであり、実在の値ではない。`常時観測点コード` は数値型で桁数は可変であり、ゼロ埋めは不要。
  - 置換後の完全形の例は `cql_filter=時間コード=${TC} AND 常時観測点コード=3310890`。ジオコーディングも省略する。

## 5. レスポンスの読み方

成功時は GeoJSON の `FeatureCollection`。`features[]` の 1 件が 1 観測点である。

次のリクエスト (東京都千代田区丸の内[139.767197, 35.681561]を中心に BBOX ±0.15 度、時間コード 202612120805、一般国道) で `/tmp/jartic-volume.json` に保存する。以降のコマンド例はこのファイルを参照する。

```sh
curl -sS -G 'https://api.jartic-open-traffic.org/geoserver' \
  --data-urlencode 'service=WFS' \
  --data-urlencode 'version=2.0.0' \
  --data-urlencode 'request=GetFeature' \
  --data-urlencode 'typeNames=t_travospublic_measure_5m' \
  --data-urlencode 'srsName=EPSG:4326' \
  --data-urlencode 'outputFormat=application/json' \
  --data-urlencode 'exceptions=application/json' \
  --data-urlencode "cql_filter=道路種別=3 AND 時間コード=202612120805 AND BBOX(ジオメトリ,139.617197,35.531561,139.917197,35.831561,'EPSG:4326')" \
  -o /tmp/jartic-volume.json
```

このレスポンスの `features[0]` (`常時観測点コード` `3110010`) は次のとおり。件数はライブデータのため変動する。

```json
{
  "type": "Feature",
  "id": "t_travospublic_measure_5m.196151025.202612120805",
  "geometry": {
    "type": "MultiPoint",
    "coordinates": [[139.7049058, 35.58550262]]
  },
  "geometry_name": "ジオメトリ",
  "properties": {
    "地方整備局等番号": 83,
    "開発建設部／都道府県コード": "",
    "常時観測点コード": 3110010,
    "収集時間フラグ（5分間／1時間）": "1",
    "観測年月日": 20261212,
    "時間帯": 805,
    "上り・小型交通量": 77,
    "上り・大型交通量": 11,
    "上り・車種判別不能交通量": 2,
    "上り・停電": "0",
    "上り・ループ異常": "0",
    "上り・超音波異常": "0",
    "上り・欠測": "0",
    "下り・小型交通量": 63,
    "下り・大型交通量": 6,
    "下り・車種判別不能交通量": 2,
    "下り・停電": "0",
    "下り・ループ異常": "0",
    "下り・超音波異常": "0",
    "下り・欠測": "0",
    "道路種別": "3",
    "時間コード": 202612120805
  }
}
```

- 様式 1・2 の `properties` は方向別 (上り/下り) に分かれる。各方向はさらに車種別 (小型/大型/車種判別不能) の交通量を持つ。単位は様式 1 が台/5 分、様式 2 が台/時。
- 値の型は次のとおり。
  - 交通量本体 (`上り・小型交通量` `上り・大型交通量` `上り・車種判別不能交通量`、下りも同様) と `常時観測点コード` `時間コード` `時間帯` `観測年月日` `地方整備局等番号` は JSON の数値型であり、文字列ではない。一方、`道路種別` と各種フラグ (`上り・欠測` `下り・欠測` `停電` `ループ異常` `超音波異常`) は `"0"`/`"1"`/`"3"` のような文字列型である。
- ある方向の交通量は小型・大型・車種判別不能を足して求める。両方向の合計はさらに上りと下りを足す。
  - 様式 1・2 の実キーは `上り・小型交通量` `上り・大型交通量` `上り・車種判別不能交通量` (下りは `下り・…`) であり、`上り・小型` のような略記ではない。
  - 1 点の合計は次で求まる。

    ```sh
    jq '.features[0].properties
      | (.["上り・小型交通量"] + .["上り・大型交通量"] + .["上り・車種判別不能交通量"]) as $up
      | (.["下り・小型交通量"] + .["下り・大型交通量"] + .["下り・車種判別不能交通量"]) as $down
      | {"上り": $up, "下り": $down, "合計": ($up + $down)}' /tmp/jartic-volume.json
    ```

    型が確認できないレスポンスでは、`jq '.features[0].properties | to_entries | map({key, value, type: (.value|type)})'` で型を確認する。数値型でなければ合算前に `tonumber` を挟んで数値化する (例: `(.["上り・小型交通量"] | tonumber)`)。理由: 値が数値型であることを未確認のまま `+`/`add` を使うと文字列連結になりうるため。
- 欠測フラグを確認する。`null` の点は必ず `上り・欠測`/`下り・欠測` が `"1"` である。ただし逆は成り立たない。
  - `欠測="1"` でも交通量が数値のまま入る点がある。よって 1 点の値が欠けているかは、欠測フラグではなく「各交通量の値そのものが `null` かどうか」で判定する。複数点の合計から外す基準は次の項に従う。
  - `停電`/`ループ異常`/`超音波異常` が `"1"` の点も異常であり、これらも `null` を伴わずに立つことがある。
- 複数観測点をまとめて合計する場合は、欠測だけでなく `停電`/`ループ異常`/`超音波異常` も除外する。

  ```sh
  jq '[.features[].properties
      | select(
          .["上り・欠測"] != "1" and .["下り・欠測"] != "1"
          and .["上り・停電"] != "1" and .["下り・停電"] != "1"
          and .["上り・ループ異常"] != "1" and .["下り・ループ異常"] != "1"
          and .["上り・超音波異常"] != "1" and .["下り・超音波異常"] != "1"
        )
      | (.["上り・小型交通量"] + .["上り・大型交通量"] + .["上り・車種判別不能交通量"])
      + (.["下り・小型交通量"] + .["下り・大型交通量"] + .["下り・車種判別不能交通量"])]
    | {n: length, sum: add}' /tmp/jartic-volume.json
  ```

- `時間帯` は `hhmm`、`時間コード` は `YYYYMMDDhhmm`、`常時観測点コード` で観測点を識別する。座標は `geometry.coordinates` (`[経度, 緯度]`)。
- 様式 3・4 (CCTV) は項目名が異なる。上り側のキーは `上り・自動車交通量（集計値）` `上り・小型交通量（集計値）` `上り・大型交通量（集計値）` `上り・小型大型判別不能交通量（集計値）` であり、下りも同様に持つ。これらも数値型。
  - フラグ (`カメラプリセット位置` 等) は方向別に分かれておらず 1 点につき 1 組しか無い。`カメラプリセット位置` が `"1"` の場合は両方向とも交通量 4 項目がいずれも `null` になる。
  - 一方、`カメラプリセット位置="0"` は正常な状態だが、片方向だけ交通量 4 項目が全て `null` になる点がある。CCTV はフラグではなく方向ごとの `null` 判定で欠測を扱う。

    ```sh
    curl -sS -G 'https://api.jartic-open-traffic.org/geoserver' \
      --data-urlencode 'service=WFS' \
      --data-urlencode 'version=2.0.0' \
      --data-urlencode 'request=GetFeature' \
      --data-urlencode 'typeNames=t_travospublic_measure_5m_img' \
      --data-urlencode 'srsName=EPSG:4326' \
      --data-urlencode 'outputFormat=application/json' \
      --data-urlencode 'exceptions=application/json' \
      --data-urlencode 'cql_filter=時間コード=202612120805 AND 常時観測点コード=3810470' \
      -o /tmp/jartic-volume-cctv.json
    jq '.features[0].properties
      | {"上り": (.["上り・自動車交通量（集計値）"] // "欠測"), "下り": (.["下り・自動車交通量（集計値）"] // "欠測")}' \
      /tmp/jartic-volume-cctv.json
    ```

    `null` 判定を挟まずに合算すると片方向が欠けたまま「合計」として報告してしまう。理由: `+`/`add` は `null` を 0 として扱うため。

## 0 件・エラーの切り分け

- 0 件時の対処は次の順で行う。照会の総数は各段の上限の合計で、元の種別が 3 なら最大 8 回 (段 1 が 5、段 3 が 2、段 4 が 1)、種別 1 なら段 2 の 1 回を足して最大 9 回になる。ジオコーディングと、ヒットした後の確認は数えない。各段は直前の段で確定したパラメータ (時間コード・BBOX・道路種別) を引き継ぎ、その段で変えるものだけを変える。
  1. 時間コードを遡る。現在を丸めた時間コードから 4 スロット (= 20 分。反映ラグ分) 前までが範囲で、道路種別は元の照会のまま変えない。丸めた時間コードが `1030` なら `1030` `1025` `1020` `1015` `1010` の順に照会し、最大 5 回で終える。
  2. 種別 3 で切り分け照会する。元の照会が種別 3 なら同じ照会の繰り返しになるので省く。種別 1 の 0 件が観測点不在であることが多くても、この順序は種別 1 にも当てはまり、段 1 を省いて段 2 へ進まない。理由: 反映ラグによる 0 件を排さないと、段 2 の結果から観測点不在と確定できない。
  3. BBOX を系列で拡大する。時間コードは遡った中で最も古いスロットに据え置く。
  4. CCTV (様式 3) を 1 回試す。ここで変えるのは typeNames のみで、道路種別は元の照会と同じ値に据え置き、BBOX と時間コードは「直前に実施した (またはヒットが確認できた) 照会と同じ値」を使う。0 件フローから来た場合は最大まで広げた BBOX、1 点ヒットの近傍確認から来た場合は元の BBOX がそれに当たる。
  5. 打ち切る。
- 0 件: `features` が空配列で `crs` が `null`。
  - 時間コードを遡ってもなお 0 件なら、種別 1・3 とも BBOX を ±0.05 → ±0.10 → ±0.15 度の系列で広げる。それでも 0 件なら CCTV (様式 3) を 1 回試して打ち切る。広域へ無限に広げない。種別 1 の 0 件は観測点不在が通常である (「1. 道路種別の判定」参照)。
  - 種別 3 は種別 1 よりはるかに密である (全国で約 950 点対約 60 点)。市街地では ±0.05〜±0.10 度でヒットすることが多いが、山間部では ±0.15 度まで広げても 1 点程度になる。
- 打ち切って「取得不可」で終える場合、同じ BBOX で取れた一般国道 (種別 3) の値があれば「参考値 (別道路)」と明示して添えてよい。その際も観測時刻・観測点・道路種別の注記を省かない。
- 0 件が「観測点不在」か「API・時間コードの不備」かを切り分けるには、同じ BBOX・時間コードで一般国道 (種別 3) を 1 回照会する。時間コードは、(1) の遡りを実施済みなら「遡った中で最も古いスロット」(反映ラグの影響が最小のもの) を使う。
  - 点が返れば API と時間コードは正常であり、種別 1 の 0 件は観測点不在と確定できる。
  - これを根拠に「API が高速を提供していない」ではなく「その地点に高速の観測点が無い」と答える。
- HTTP 400 で `{"message": ...}`: 必須パラメータ (`typeNames` など) の欠落。
- HTTP 200 で `{"version": ..., "exceptions": [...]}`: `typeNames` などの値が不正 (`exceptions=application/json` 指定時)。
- `{"errorMessage": ..., "errorType": ...}`: ペイロードサイズ超過。BBOX か期間を狭める。
- HTTP 200 で `{"message": "Internal server error"}`: 時間コード未指定の全国照会で返る。時間コードや BBOX を加えて絞り込み、再試行する。

以下はレスポンスの例である。`timeStamp` は取得時刻 (UTC)。

0 件 (高速自動車国道、海上の狭い BBOX、時間コード 202612120805)。HTTP 200 で `features` が空配列、`crs` が `null`。

```sh
curl -sS -G 'https://api.jartic-open-traffic.org/geoserver' \
  --data-urlencode 'service=WFS' \
  --data-urlencode 'version=2.0.0' \
  --data-urlencode 'request=GetFeature' \
  --data-urlencode 'typeNames=t_travospublic_measure_5m' \
  --data-urlencode 'srsName=EPSG:4326' \
  --data-urlencode 'outputFormat=application/json' \
  --data-urlencode 'exceptions=application/json' \
  --data-urlencode "cql_filter=道路種別=1 AND 時間コード=202612120805 AND BBOX(ジオメトリ,139.85,35.50,139.90,35.55,'EPSG:4326')"
```

```json
{"type": "FeatureCollection", "features": [], "totalFeatures": 0, "numberMatched": 0, "numberReturned": 0, "timeStamp": "2026-12-11T23:30:20.074Z", "crs": null}
```

`typeNames` の欠落 (HTTP 400)。上記のリクエストから `typeNames` の行と `BBOX` を除き、`cql_filter=道路種別=3` のみにした。

```sh
curl -sS -w '\nHTTP %{http_code}\n' -G 'https://api.jartic-open-traffic.org/geoserver' \
  --data-urlencode 'service=WFS' \
  --data-urlencode 'version=2.0.0' \
  --data-urlencode 'request=GetFeature' \
  --data-urlencode 'srsName=EPSG:4326' \
  --data-urlencode 'outputFormat=application/json' \
  --data-urlencode 'exceptions=application/json' \
  --data-urlencode 'cql_filter=道路種別=3'
```

```json
{"message": "Missing required request parameters: [typeNames]"}
HTTP 400
```

`typeNames` の値が不正 (HTTP 200)。上記から `typeNames=t_nonexistent` を加えただけの違い。

```json
{"version": "2.0.0", "exceptions": [{"code": "InvalidParameterValue", "locator": "typeName", "text": "Feature type :t_nonexistent unknown"}]}
```

時間コードの省略 (HTTP 200)。`cql_filter` を `道路種別=3` のみにした全国照会で、`message` が `Internal server error` になった。`-w` の出力を末尾に付けている。

```sh
curl -sS --max-time 60 -w '\n%{http_code}\n' -G 'https://api.jartic-open-traffic.org/geoserver' \
  --data-urlencode 'service=WFS' \
  --data-urlencode 'version=2.0.0' \
  --data-urlencode 'request=GetFeature' \
  --data-urlencode 'typeNames=t_travospublic_measure_5m' \
  --data-urlencode 'srsName=EPSG:4326' \
  --data-urlencode 'outputFormat=application/json' \
  --data-urlencode 'exceptions=application/json' \
  --data-urlencode 'cql_filter=道路種別=3'
```

```json
{"message": "Internal server error"}
200
```

## 注意

- 各種トラカンは観測条件により精度が大きく変動する。気象や機器故障で不正確なデータが含まれることがあり、国土交通省による正式な交通量の調査結果ではない。職員によるデータチェックも実施されていない。
- 一時ファイルは `/tmp/jartic-volume*.json` のように絶対パスで指定し、bash の作業ディレクトリに依存させない。相対パスにするとツール呼び出しの間で作業ディレクトリが変わり見失う。後続の `jq` も同じ絶対パスを参照する。使用後に削除する。
  - `jq` の前にファイルの存在を確認し、無ければ再取得する。理由: 実行環境によっては `/tmp` がコマンド呼び出し間で永続しないことがあるため。
- 取得値を提示する際は観測時刻 (時間コード) と観測点を必ず添え、欠測・異常があればその旨を明示する。推測で値を埋めない。
