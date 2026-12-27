---
name: owntracks
description: >-
  OwnTracks Recorder から位置を読む。スマホから届く現在地を読む手順。「いまどこ」「現在地」「どのくらい移動した」「いま何で移動している」「最後に位置が届いたのはいつか」といった問いで使う。最新の位置とその鮮度を読む jq の手順、直近の移動の履歴を区間ごとの距離と速さにして読む jq の手順を持つ。端末の OwnTracks の送信頻度を move と significant で切り替える script と、古い位置を端末に催促して読み直す手順も持つ。位置の書き込み、ジオフェンス、座標から地名を引くことは扱わない。座標の周りの道路や線路を引いて移動手段を道路の乗り物か鉄道かに絞るのは gsi skill の仕事で、この skill は速さまでを読み、手段を名指す前に gsi へ回す。
---

# 現在地

スマホの現在地を読み、いまの場所・直近の移動・移動の速さを答える。

## 前提

- 位置は OwnTracks Recorder が持つ。位置は HTTP API で読むだけで、書かない。端末へ MQTT で送るのは、送信頻度を切り替える設定の cmd と、位置の催促の cmd の 2 つだけである。手順は「送信頻度の切替」と「位置の催促」にある。
  - Recorder の URL は環境変数 `OWNTRACKS_RECORDER_URL` から読む。末尾に `/` は付けない。未設定または空なら、以降の `curl` は実行せず、利用者に設定を求める。
  - `GET /api/0/last`: 端末ごとの最新の位置。
  - `GET /api/0/locations`: 端末ごとの履歴。
  - API の OpenAPI の定義は無い。仕様は Recorder の `API.md` にある。
- 応答の実物、`jq` の式の説明、出力の項目の一覧は `references/responses.md` にある。式を書き換えるときと、応答が想定と違うときに読む。
- 手順の `date -d` は GNU date (coreutils) を前提にする。
- `scripts` の CLI (送信頻度の切替と位置の催促) を実行するには、Bun 1.5 以上が要る。
- 位置はスマホが送ったときだけ更新される。送られなければ古いままで、いまの場所とは限らない。

## 最新の位置

端末ごとの最新の位置は次で読む。

```sh
curl -sS "${OWNTRACKS_RECORDER_URL:?}/api/0/last" | jq --argjson now "$(date +%s)" '.[] | {user: .username, device, lat, lon, time: (.tst | todate), age_min: (($now - .tst) / 60 | floor), acc_m: .acc, alt_m: .alt, batt}'
```

端末ごとに 1 つの JSON が出る。2 つ以上出たら、どれを使うかを利用者に確かめる。

`time` は位置を取得した時刻 (UTC)、`age_min` は取得から現在までの分 (切り捨て) である。時刻を答えに書くときは、利用者の時間帯に直す。時間帯が分からなければ、シェルの `date` の時間帯を使い、答えに時間帯を書く。端末が送らなかった項目は `null` になる。

次の位置は「いまの場所」として扱わない。

- `age_min` が 30 以上の位置。
- `age_min` が -5 より小さい位置。端末の時計が 5 分を超えて進んでいる。

`age_min` が -5 以上 0 未満の位置は、端末の時計がわずかに進んでいるだけなので、`age_min` が 0 と同じに扱い、「いまの場所」として使う。

`age_min` が 30 以上なら、「位置の催促」を 1 回行ってから読み直す。`age_min` が -5 より小さい位置は時計のずれなので、催促の対象にしない。

`age_min` の判定を通った位置でも、`acc_m` が 100 以上なら場所を言い切らない。「読み方」の `acc_m` の項目に従って誤差の範囲を添え、「いまはこの付近」として答える。位置は新しいので、催促の対象にしない。

## 履歴と速さ

直近の移動の履歴を、区間ごとの距離と速さにして読む。`curl` で Recorder の履歴を取り、`jq` で並べ直して計算する。

`<user>`・`<device>` は、「最新の位置」の出力の `user`・`device` を使う。期間を変えるときは `6 hours ago` を書き換える。`from` は UTC で渡す。Recorder は epoch 秒を受け付けない (HTTP 416 になる)。

依頼の期間が「2 時間くらい」等と曖昧なら、言われた長さをそのまま `from` に使い、答えに取得した範囲 (最初と最後の位置の時刻) を書く。理由: 広げると依頼の外の移動が合計に入る。

```sh
curl -sS -G "${OWNTRACKS_RECORDER_URL:?}/api/0/locations" --data-urlencode 'user=<user>' --data-urlencode 'device=<device>' --data-urlencode "from=$(date -u -d '6 hours ago' +%Y-%m-%dT%H:%M:%S)" | jq -c '
  def rad: . * 3.141592653589793 / 180;
  def km($a; $b):
    (($b.lat - $a.lat) | rad) as $dlat | (($b.lon - $a.lon) | rad) as $dlon
    | (($dlat / 2 | sin) * ($dlat / 2 | sin) + ($a.lat | rad | cos) * ($b.lat | rad | cos) * ($dlon / 2 | sin) * ($dlon / 2 | sin)) as $h
    | 6371 * 2 * ($h | sqrt | asin);
  def jst: . + 32400 | strftime("%Y-%m-%dT%H:%M:%S+09:00");
  [.data[] | select(._type == "location")] | unique_by(.tst) as $p
  | [range(1; $p | length) | $p[. - 1] as $a | $p[.] as $b
      | km($a; $b) as $d | ($b.tst - $a.tst) as $dt
      | {from: ($a.tst | jst), to: ($b.tst | jst), min: ($dt / 60 | round), km: ($d * 100 | round / 100), kmh: ($d / $dt * 3600 * 10 | round / 10), acc_m: [$a.acc, $b.acc], lat: $b.lat, lon: $b.lon, vel: $b.vel, cog: $b.cog}]
  | {total_km: ((map(select(.min <= 30) | .km) | add // 0) * 10 | round / 10), segments: .}'
```

出力は隣り合う 2 つの位置の間 (区間) を時刻の昇順に並べた `segments` と、`total_km` である。

- `km`・`kmh`: 区間の直線距離と、それによる平均の速さ。
- `lat`・`lon`: 区間の終わりの位置。
- `vel`: 区間の終わりの位置で端末が測った速さ (km/h)。2 点の間の平均ではない。
- `cog`: 区間の終わりの位置で端末が測った進行方向 (度、北が 0 で時計回り)。iOS だけが送る。
- `vel`・`cog` は、端末が 0 のときは送らないので `null` になる。止まっている位置では `null` が普通である。
- `total_km`: 間が 30 分を超えない区間の `km` の合計。

位置が 1 件以下なら、`segments` は空で `total_km` は 0 になる。

`jq` がエラーで終わったときは、`<user>`・`<device>`・`from` を確かめる。Recorder は引数が不正だと JSON でない本文を返す。

### 速さの読み方の目安

区間の `min`・`km`・`kmh`・`acc_m` を、次の表の上から順に当てる。最初に当たったものを採る。位置の誤差が大きく移動手段の根拠にしない区間 (条件は「読み方」の `acc_m` の項目) には、この表を当てない。

| 条件                                                                  | 読み方                                     |
| --------------------------------------------------------------------- | ------------------------------------------ |
| `min` が 30 を超える                                                  | 速さを信用しない。その間の動きは分からない |
| `km` を m に直した値が両端の `acc_m` の和以下、または `kmh` が 1 未満 | 静止。位置のぶれと区別できない             |
| `kmh` が 7 未満                                                       | 徒歩                                       |
| `kmh` が 30 未満                                                      | 自転車、渋滞、市街地の乗り物               |
| `kmh` が 130 未満                                                     | 車、バイク、在来線                         |
| `kmh` が 350 未満                                                     | 新幹線など                                 |
| 上のどれにも当たらない (`kmh` が 350 以上)                            | 航空機                                     |

`acc_m` に `null` がある区間は、誤差との比較を飛ばし、`kmh` だけで読む。

この目安は初期値で、実際のデータで見直す前提である。

## 読み方

- 催促しても最新の位置が「いまの場所」として扱えないとき (「最新の位置」の決まり) は、何分前の位置かを添えて答える。催促しない場合 (利用者が MQTT へ送らないよう求めた場合など) も、同じく何分前の位置かを添えて答え、いまの場所と言い切らない。
- 履歴でも、最後の区間の `to` が 30 分以上前なら、その区間の速さを「いまの状態」として言わない。最後の位置が何分前かを添えて答える。
- 「いまの状態」の速さに使えるのは、`to` が 30 分未満前で、両端の `acc_m` が 100 未満の、最後の区間だけである。最後の区間がこの条件を外れたら、それより前の区間に遡って「いまの状態」としない。理由: 間に挟まる区間で手段が変わりうる。
  - 前の区間の速さは「何時ごろは」と時刻を添えた過去の状態として答えてよい。
- `acc_m` が大きい位置 (目安として 100 以上) は場所を言い切らない。誤差の範囲を添える。
  - 両端のどちらかの `acc_m` が 100 以上の区間は、位置が飛んだだけのことがある。その区間の `kmh` は速さの目安の表に当てず、移動手段の根拠にしない。
  - `total_km` はこの区間も合計に含む。含まれているときは、含んだ値を答え、距離が実際より長く出ている可能性を添える。
    - その区間を除いた値は、利用者が求めたときだけ出す。理由: 位置が飛んだ区間にも実際の移動が含まれうるので、除いた値は実際より短く出うる。
- 速さは直線距離による区間の平均で、移動手段そのものではない。曲がった道では実際より遅く出る。
  - 手段を名指すときは、会話の文脈と突き合わせる。突き合わせる材料が無ければ、速さの目安の範囲で言う (「30 km/h 未満の乗り物か自転車」など)。
- 道路の上か線路の上かの判定は gsi skill に任せる。理由: この skill は道路や線路の情報を読まず、速さだけでは道路の乗り物と鉄道を区別できない。
  - 移動手段を答える途中で、道路か線路かで手段が分かれる場合 (車と在来線など) は、手段を名指す前に gsi skill で確かめる。gsi skill が使えないときは、道路か線路かを判定しない。速さを答え、道路か線路かはこの skill では判定できないことも答える。
  - 座標を渡されて道路か線路かだけを聞かれた場合は、この skill の手順 (Recorder の読み取り・催促) を実行せず、gsi skill に任せる。gsi skill が使えないときは、この skill では判定できないことを答える。

## 送信頻度の切替

端末の OwnTracks に `setConfiguration` を MQTT で 1 回送り、位置を送る頻度を切り替える。送る設定は mode ごとに固定で、任意のキーは渡せない。

```sh
bun --cwd="${CLAUDE_SKILL_DIR}/scripts" monitoring.ts <move|significant> --user <user> --device <device>
```

`--cwd` で bun の cwd を skill の `scripts` にする。省かない。理由: bun は既定で呼び出し元の cwd にある `bunfig.toml`・`.env`・`tsconfig.json` を読む。付けないと利用者のプロジェクトの設定が CLI に適用され、`tsconfig.json` の `paths` によっては CLI の代わりに利用者のプロジェクトのファイルが実行される。`.env` の読み込みと依存の自動インストールは、skill の `bunfig.toml` の `env = false` と `auto = "disable"` で止めている。パスは変数に代入せず、各コマンドにリテラルで書き下す。理由: エージェントのシェルはコール間で cwd・変数を失う。

パスの先頭が `${` で始まる変数の形のまま見えている場合は、skill として読み込まれていない。その場合は `${CLAUDE_SKILL_DIR}` をこの `SKILL.md` があるディレクトリの絶対パスに読み替える。理由: その変数はシェルでは空になる。

`<user>`・`<device>` は、「最新の位置」の出力の `user`・`device` を使う。成功すると `sent <mode> to <topic>` を 1 行出す。失敗すると終了コード 1 で終わり、stderr に `monitoring: <理由>` を 1 行出す (例: `monitoring: OWNTRACKS_MQTT_PASSWORD is not set`)。

- `move`: `monitoring` を 2 (Move) にし、`pegLocatorFastestIntervalToInterval` を true、`moveModeLocatorInterval` を 60 秒にする。60 秒は電池を優先して端末の既定の 10 秒から延ばした初期値である。
  - `pegLocatorFastestIntervalToInterval` と `moveModeLocatorInterval` は Android だけに効く。iOS では `monitoring` だけが切り替わり、送る間隔は端末の `locatorDisplacement` と `locatorInterval` で決まる (公式の既定は 100 m と 300 秒)。
- `significant`: `monitoring` を 1 (Significant) にし、`pegLocatorFastestIntervalToInterval` を false にする。
- Quiet と Manual には落とさない。位置が届かなくなる。

`${CLAUDE_SKILL_DIR}/scripts` に `node_modules` が無ければ、先に依存を入れる。

```sh
bun install --production --omit optional --cwd "${CLAUDE_SKILL_DIR}/scripts"
```

接続先と認証は env の `OWNTRACKS_MQTT_URL`・`OWNTRACKS_MQTT_USERNAME`・`OWNTRACKS_MQTT_PASSWORD` から読む。どれかが空なら、上の失敗の形で送らずに終わる。`OWNTRACKS_MQTT_URL` は `ws://` か `wss://` で始まる値にする。

反映は端末が次の位置を送ってから確かめる。送る前に `date +%s` の値を控える。次の `curl` で `tst` が控えた値より後で、`m` が mode と合うかを見る。`m` は 1 が Significant、2 が Move である。

```sh
curl -sS "${OWNTRACKS_RECORDER_URL:?}/api/0/last" | jq '.[] | {user: .username, device, tst, m}'
```

切替の直後に次の位置を待てないときは、「位置の催促」で位置を送らせて `m` を見てよい。

位置に `m` が無いと `null` が出て、確かめられない。

## 位置の催促

最新の位置が古いとき、端末の OwnTracks に `reportLocation` を MQTT で 1 回送り、位置を送らせる。

1. 次を実行する。依存の導入・env は「送信頻度の切替」と同じである。

   ```sh
   bun --cwd="${CLAUDE_SKILL_DIR}/scripts" monitoring.ts report --user <user> --device <device>
   ```

2. 次で 20 秒待ってから 1 回だけ読み直す。

   ```sh
   sleep 20 && curl -sS "${OWNTRACKS_RECORDER_URL:?}/api/0/last" | jq --argjson now "$(date +%s)" '.[] | {user: .username, device, lat, lon, t, time: (.tst | todate), age_min: (($now - .tst) / 60 | floor), acc_m: .acc, alt_m: .alt, batt}'
   ```

- 読み直した位置は「最新の位置」の決まりで判定し直す。`age_min` が 30 未満なら「いまの場所」として使う。`t` が `r` なら、催促への応答である。
- Significant と Move のどちらのモードの端末も、催促に応答する。応答の位置は `t` が `r` で、送信から 10 秒以内に Recorder に載る。
- `age_min` が 30 以上のままなら、催促を繰り返さず、古い位置として「読み方」の決まりで答える。script が失敗したとき (env が空、`the device is not subscribed to the cmd topic` 等) も同じである。
- `sent report to <topic>` は、broker が受け取ったことを示すだけで、端末に届いたことは示さない。端末は online とは限らない。公式の文書は QoS 1 以上で送るよう求め、端末は次に動き出したときに受け取って応答するとしている。
- 催促は 1 回の読み取りにつき 1 回までにする。催促のたびに端末が測位する。
- Android の Manual モードは `reportLocation` を無視する (公式の記載)。

圏外の端末へ送った cmd (催促と頻度の切替の両方) が、復帰後に届くか、端末が応答するかは未確認である。

## 扱わないこと

- 位置の書き込み。
- ジオフェンス。
- 座標から地名を引くこと。
- 道路や線路の判定。gsi skill に任せる (回す条件は「読み方」にある)。
