# jartic-traffic-volume

指定の道路・エリアの現在の交通量を JARTIC 交通量 API (国土交通省) から取得する skill。地名・道路名を skill `geocoding` で緯度経度へ変換し、WFS 2.0.0 GetFeature を BBOX と時間コードで叩く。

## できること

「国道◯号の今の交通量」「◯◯付近の混雑」など、特定の道路や地点の最新交通量を取得できる。

## 前提

交通量 API 利用規約への同意が前提で、同意が得られるまで API を呼ばない。

## 対象外

県道・市道は対象外で、対象は高速自動車国道と一般国道のみ。将来の渋滞予測も対象外で、予測は [jartic-traffic-jam-forecast](../jartic-traffic-jam-forecast/) を使う。

## 発動する場面

特定の道路や地点の最新交通量を聞かれたとき。

詳細は [SKILL.md](./SKILL.md) を参照。
