---
name: google-health
description: >-
  Google Health API (REST v4) から Fitbit・Pixel Watch の歩数・運動・消費カロリー・心拍・睡眠・体重・体脂肪率を取得し、食事の記録など書き込み系のデータ型を登録・削除する手順。
  表に無いデータ型も `--filter` 生指定・`get`・`rollup` で読める。
  「歩数」「今日の運動」「消費カロリー」「心拍」「睡眠時間」「体重」「体脂肪率」「Fitbit」「Pixel Watch」「Google Health」「食事の記録」「食事を登録」「食事を削除」「記録を消して」「摂取カロリー」などを聞かれた際に使う。
  初回は OAuth client の取り込み (`auth-setup`) と認可が必要。
  Fitbit Web API を直接叩く用途・Google Fit (廃止済み)・Health Connect (端末内 API でサーバから読めない) の代替ではない。ただし体重・体脂肪率は Health Connect 経由 (Health Planet アプリ由来) でも取得できる。データ源としての Fitbit 機器・Pixel Watch は対象。
---

# Google Health のデータ取得・登録

Google Health API (REST v4) から、Fitbit・Pixel Watch が記録した歩数・Active Minutes・Active Zone Minutes・距離・運動セッション・総消費カロリー・心拍・睡眠・体重・体脂肪率の記録を取得し、食事の記録 (`nutrition-log`) など書き込み系のデータ型を登録する手順。

## 共通

### 実行方法

コマンド (`auth-setup` ・ `auth` ・ `auth-url` ・ `token` ・ `datapoints` ・ `daily-rollup` ・ `get` ・ `rollup` ・ `create` ・ `update` ・ `batch-delete`) は、`google-health/scripts` を `npx --no --prefix` に指定して実行する。形は次のとおり。

```sh
npx --no --prefix "<scripts の絶対パス>" -- <コマンド> [引数]
```

`--no` は未インストールのパッケージを registry から取りに行かないための指定で、bin 名が汎用名のため必須。`--` も必須で、無いと npm 11 が `--config` 等のフラグを自分の設定として取り込む。

パスは変数に代入せず、最初に 1 度だけ次のコマンドで絶対パスを確定し、以降はその結果をそのままリテラルで書き下す。理由: エージェントのシェルはコール間で cwd・変数を失う。

```sh
for d in "$PWD/.claude/skills/google-health" "$HOME/.claude/skills/google-health" "$PWD/google-health"; do
  if [ -d "$d/scripts" ]; then
    echo "$d/scripts"
  fi
done
```

- この skill のリポジトリ本体 (`ansanloms/skills`) 内で作業している場合は `$PWD/google-health/scripts` がヒットする。
- 複数ヒットしたら先に見つかったものを使う。
- 0 件のときは実際のインストール先を確認してから進める (推測でパスを組み立てない)。

Node.js 24.2 以上が要る。依存 (gunshi) は `<scripts の絶対パス>/node_modules` が無いときに `npm ci --omit=dev --prefix "<scripts の絶対パス>"` で入れる。devDependencies は実行に不要なので入れない。`--prefix` は bin の解決先を指定するだけで、CLI の cwd は呼び出し元のまま変わらない。

### OAuth client と環境変数

OAuth client (client_id・client_secret) は環境変数では渡さない。Google Cloud からダウンロードした client JSON (Desktop app 型) を、初回に `auth-setup --oauth-client-file <path>` で 1 回取り込む。以後のコマンドは取り込んだ写し `${XDG_CONFIG_HOME:-$HOME/.config}/google-health/client_credentials.json` を読むので、環境変数もフラグも要らない。手順は `references/setup.md` にある。

`XDG_CONFIG_HOME` は絶対パスのときだけ使い、未設定・空・相対パスなら `$HOME/.config` を使う。置き場所のディレクトリが無ければ、途中の親ディレクトリも含めて `auth-setup` が 0700 で作る。既にあるディレクトリのパーミッションは変えない。写しは 0600 にする。このディレクトリには client_secret とリフレッシュトークンが入るので、dotfiles のリポジトリやバックアップの同期の対象に含めない。

任意の環境変数は次の 1 つ。

| 変数名                     | 必須 | 意味                                                                                                                                                  |
| -------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_HEALTH_TOKEN_PATH` | 任意 | トークン (access_token・refresh_token 等) を保存する JSON ファイルの絶対パス。未設定なら `${XDG_CONFIG_HOME:-$HOME/.config}/google-health/token.json` |

`redirect_uri` は port (既定 8765) から `http://localhost:<port>` を組み立ててスクリプト側で使うため、環境変数にはしない。

`GOOGLE_HEALTH_TOKEN_PATH` で既定と別の場所を指すときは、cwd に依存しないよう絶対パスで設定する。スクリプトは値をそのままパスとして使い、`~` を展開しない。親ディレクトリは事前に作成しておく (`auth` ・ `token` は親ディレクトリを自動作成しない)。`auth-setup --oauth-client-file` だけがファイルのパスを引数に取る (`--body` は JSON 文字列か `-` で標準入力)。

既存のトークンファイルを使い続けられるのは、そのトークンを取得したときの OAuth client の JSON を `auth-setup` で取り込んだ場合に限る。その場合は、各コマンドの前に `GOOGLE_HEALTH_TOKEN_PATH` を次の形で前置する。認可し直すときの `auth` ・ `token` にも同じ前置きを付ける。理由: 前置きが無いと、新しいトークンは既定の `token.json` に保存される。

```sh
GOOGLE_HEALTH_TOKEN_PATH=<既存のトークンファイルの絶対パス> \
  npx --no --prefix "<scripts の絶対パス>" -- <コマンド> [引数]
```

トークンファイルは取り込んだ OAuth client で取得したものを使う。アクセストークンの更新が HTTP 401 (`unauthorized_client`) で失敗したら、`references/setup.md` を読み、取り込んだ client で認可し直す。

### 認証

- 全スコープが Restricted。OAuth 同意画面の user type は Personal (Personal mode) を前提にする。審査は不要で、認可できるのはアプリを作成した Google アカウント 1 つだけ。
- 認可用の 4 コマンド (`auth-setup` ・ `auth` ・ `auth-url` ・ `token`) を除く各コマンドは、アクセストークンの期限切れ (`obtained_at` + `expires_in` 秒 - 60 秒のマージンを過ぎた場合) を実行前に自動検出し、リフレッシュトークンで更新する。更新後のトークンはトークンファイルへ書き戻す。
- OAuth client が未設定のエラーが出たとき、トークンファイルが無いとき、再認可を促されたとき、`SERVICE_DISABLED` (HTTP 403) が返ったときは、`references/setup.md` を読んで認可する。認可は人手のブラウザ操作を含む。

### 制約

- レート制限はユーザ単位 300 requests/minute。超過すると 429 が返る。出典: <https://developers.google.com/health/rate-limits>
- データ源は Fitbit・Pixel Watch と、Health Connect 経由の一部データ型 (体重 `weight` ・ 体脂肪率 `body-fat`)。出典: <https://developers.google.com/health/about>
- Google Fit REST API は廃止済み (新規登録は 2024-05-01 終了、サポートは 2026 年末まで、代替なし)。Health Connect は端末内 API でサーバから読めない。Google Health API がサーバから叩ける唯一の公式手段。出典: <https://developer.android.com/health-and-fitness/health-connect/migration/fit/faq>
- 料金の記載は公式ページ上に見当たらない (`/health/pricing` は 404)。
- 書き込みには対応する系統の `writeonly` スコープが要る。writeonly スコープは自分が書いたデータの編集・削除のみ可で、他ソース (Fitbit・Pixel Watch 等) が書いたデータや `foodDisplayName` だけの手入力ログは編集できない。出典: <https://developers.google.com/health/scopes>

## コマンド

`auth-setup` ・ `auth` ・ `auth-url` ・ `token` は認可用で、手順と `auth-setup` の出力の実例は `references/setup.md` にある。ここでは取得・登録系の 7 コマンドを定型で並べる。

### datapoints

dataPoint を期間指定で一覧取得する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- datapoints steps --from=2026-04-20 --to=2026-04-21
```

| 引数          | 必須 | 意味                                                                                                                                                                                                                                                            |
| ------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 位置引数      | 必須 | dataType: `steps` / `active-minutes` / `active-zone-minutes` / `distance` / `exercise` / `heart-rate` / `sleep` / `weight` / `body-fat` / `nutrition-log`                                                                                                       |
| `--from`      | 必須 | 取得範囲の開始。`YYYY-MM-DD` または RFC3339 (`--to` と同じ形式で指定する)                                                                                                                                                                                       |
| `--to`        | 必須 | 取得範囲の終了。`YYYY-MM-DD` または RFC3339。exclusive (filter は `>= from AND < to`)。日付なら `--to` の当日は含まれない。2026-09-26 を含めたければ `--to 2026-09-27` と指定する (`daily-rollup` の `--to` は inclusive で、内部で翌日 00:00:00 を end にする) |
| `--reconcile` | 任意 | 指定すると `dataPoints:reconcile` (dataSourceFamily=google-wearables) で複数ソースをマージして取得する                                                                                                                                                          |
| `--filter`    | 任意 | AIP-160 の filter 文字列を生指定する。`--from`/`--to` と同時指定するとエラー。表に無い dataType でも使えるが、その場合 `pageSize` は付けない                                                                                                                    |

注意は次のとおり。

- `--from` と `--to` は同じ形式 (どちらも `YYYY-MM-DD`、またはどちらも RFC3339) でなければエラーになる。
- `heart-rate` ・ `weight` ・ `body-fat` (いずれも Sample 型) は RFC3339 のみ受け付ける。日付形式を渡すとエラーになる。
- `exercise` ・ `nutrition-log` は日付 (`YYYY-MM-DD`) のみ受け付ける。RFC3339 を渡すとエラーになる。理由: 実 API が `<型>.interval.start_time` を filter member として認めない。
- `sleep` は `--from`/`--to` が起床時刻 (interval の終端) で切られる。理由: 実 API は開始基準の filter member (`civil_start_time`・`start_time`) を認めない。
- `--from`/`--to` に渡した日付は記録時のローカル時刻 (civil time) の暦日として扱われる。JST で記録されたデータなら JST の暦日で切られる。
- `sleep` は期間内の全セッション (昼寝を含む) を返す。夜の主睡眠は各レコードの `metadata.mainSleep: true` で見分ける。
- `mainSleep` は 1 日のうち最長のセッションに付く。主睡眠でないレコードには `mainSleep` キー自体が無いので、値が `true` かどうかで判定する。夕方の睡眠がその日の最長なら、その記録に付く。出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints>
- 睡眠時間は `summary.minutesAsleep` で答える。AWAKE を除いた実睡眠の分数に当たる。就床から起床までの長さが要るときは `summary.minutesInSleepPeriod` を使う。
- 「直近の睡眠」は `sleep.interval.endTime` が最新のレコードで選ぶ。「昨夜の睡眠」は `mainSleep: true` かつ `endTime` に `endUtcOffset` (JST なら `32400s`) を足して得た暦日が当日のレコードで選ぶ。sleep の `interval` に `civilStartTime`/`civilEndTime` は無い。
- `weight` ・ `body-fat` に `--reconcile` を付けない。`--reconcile` は google-wearables (Fitbit・Pixel Watch) 由来のデータだけをマージするため、Health Connect 由来のこの 2 型は空の `{"dataPoints":[]}` になる。
- 非対応の組み合わせ (exercise + RFC3339、heart-rate + 日付など) はリクエスト前にエラーになる。メッセージにどちらの形式なら通るかが書いてある。
- filter の組み立ては `lib/filter.ts` に集約してある。通るメンバーは「データ型とスコープ」の表を見る。
- 出力は `nextPageToken` が空になるまで全ページ結合した `{"dataPoints": [...]}`。最終ページは両キーが省略された `{}` で返ることがあり、ページ終端として扱ってそれまでの結果をそのまま返す。

出力をパースするときは `references/responses-read.md` の `datapoints <dataType> (実測)` の見出しの各節 (sleep・steps・exercise・heart-rate・weight・body-fat・nutrition-log) を読む。データ源と filter の検証記録は同ファイルの「データ源の検証記録 (実測)」「filter の検証記録 (実測)」にある。

### daily-rollup

dataType を 1 日窓 (`windowSizeDays: 1`) で集計する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- daily-rollup total-calories --from=2026-04-01 --to=2026-04-14
```

| 引数     | 必須 | 意味                                                                                                                                                                      |
| -------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 位置引数 | 必須 | dataType。identifier (kebab-case、例 `total-calories`) をそのまま URL パスに使う。14 日上限の判定は「データ型とスコープ」の表の identifier 表記と完全一致した場合のみ働く |
| `--from` | 必須 | 取得範囲の開始。`YYYY-MM-DD`                                                                                                                                              |
| `--to`   | 必須 | 取得範囲の終了。`YYYY-MM-DD` (inclusive として扱い、内部で翌日 00:00:00 を end にする)                                                                                    |

注意は次のとおり。

- 1 日窓は記録時のローカル時刻 (civil time) の暦日で区切られる。JST で記録されたデータなら JST の 1 日ごとに集計される。
- `total-calories` ・ `heart-rate` ・ `active-minutes` ・ `calories-in-heart-rate-zone` は期間 (`--to` の翌日 - `--from`) が 14 日を超えるとリクエスト前にエラーになる。
- `calories-in-heart-rate-zone` は公式リファレンスの上限リストに載る型。この skill では未実測で、scope と filter メンバーは確認していない。
- `POST .../dataTypes/<dataType>/dataPoints:dailyRollUp` を叩き、`nextPageToken` が空になるまで全ページ結合した `{"rollupDataPoints": [...]}` を出す。最終ページは両キー省略の `{}` で返ることがある。

出力をパースするときは `references/responses-read.md` の「daily-rollup total-calories (実測)」「daily-rollup steps (実測)」を読む。

### get

dataPoint 1 件を取得する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- get users/me/dataTypes/steps/dataPoints/<id>
```

| 引数     | 必須 | 意味                                                                                          |
| -------- | ---- | --------------------------------------------------------------------------------------------- |
| 位置引数 | 必須 | dataPoint name。`datapoints` ・ `create` の応答に含まれる `name` フィールドの値をそのまま使う |

注意は次のとおり。

- `GET <name>` の応答をそのまま標準出力へ出す。

出力をパースするときは `references/responses-read.md` の「get (実測)」を読む。

### rollup

任意の窓幅で dataType を集計する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- rollup steps --from=2026-04-20T00:00:00Z --to=2026-04-21T00:00:00Z --window=5m
```

| 引数       | 必須 | 意味                                                                                                          |
| ---------- | ---- | ------------------------------------------------------------------------------------------------------------- |
| 位置引数   | 必須 | dataType (表に無い型も使える)                                                                                 |
| `--from`   | 必須 | 取得範囲の開始 (RFC3339)                                                                                      |
| `--to`     | 必須 | 取得範囲の終了 (RFC3339)                                                                                      |
| `--window` | 必須 | 集計単位。`<数値>s` / `<数値>m` / `<数値>h` (例 `30s` ・ `5m` ・ `1h`)。API へは秒に正規化した `<秒>s` で送る |

注意は次のとおり。

- `POST .../dataTypes/<dataType>/dataPoints:rollUp` を `{"range": {"startTime", "endTime"}, "windowSize": "<秒>s"}` で叩き、`nextPageToken` が空になるまで全ページ結合した `{"rollupDataPoints": [...]}` を出す。
- 値が 0 の窓は応答に含まれない。

検証の記録は `references/responses-read.md` の「daily-rollup・rollup の検証記録 (実測)」にある。

### create

書き込み系のデータ型を 1 件登録する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- create nutrition-log --body='<JSON>'
```

| 引数     | 必須 | 意味                                                                  |
| -------- | ---- | --------------------------------------------------------------------- |
| 位置引数 | 必須 | dataType                                                              |
| `--body` | 必須 | 登録する DataPoint の JSON (文字列)。`-` を指定すると標準入力から読む |

注意は次のとおり。

- `POST .../dataTypes/<dataType>/dataPoints` を叩き、応答 (`Operation`) をそのまま標準出力へ出す。応答の `done` が `false` の場合は標準エラーに警告を出す (応答自体は出力する。exit code は 0 のまま)。
- `--body` は JSON として解釈できなければリクエスト前にエラーにする。parse し直した結果を送るので、キーの並び順やスペースは送信時に正規化される。
- `nutrition-log` の `energy` ・ `totalCarbohydrate` ・ `totalFat` は `{"kcal": <数値>}` ・ `{"grams": <数値>}` で通る。
- `nutrition-log` の `nutrients[]` は `{"nutrient": "<enum 名、例 PROTEIN>", "quantity": {"grams": <数値>}}` で通る。`quantity` の型は `WeightQuantity`。
- `interval` の `startTime` は `endTime` より厳密に前でなければならない。同一時刻だと 400 (`INVALID_TIME_RANGE`) になるので、単一時点の食事も 20 分程度の幅を持たせる。
- `interval` には `startUtcOffset`/`endUtcOffset` を必ず付ける (JST なら `"32400s"`)。理由: 公式リファレンスがこの 2 つを Required としている。`startTime`/`endTime` は `+09:00` のようなオフセット付き RFC3339 で渡す。
- 公式リファレンスが `nutritionLog` で Required と明記するフィールドは `interval` だけ。`foodDisplayName` は食品の表示名で、実例はいずれも付けている。出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints>
  -応答の `startTime`/`endTime` は UTC (`Z`) に正規化されるが、`civilStartTime`/`civilEndTime` は指定したオフセットの暦日時刻になる。
- `mealType` は公式リファレンスの enum: `MEAL_TYPE_UNSPECIFIED` ・ `BREAKFAST` ・ `LUNCH` ・ `DINNER` ・ `SNACK`。出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints#DataPoint>
- `nutrients[].nutrient` は `PROTEIN` のみ実測済みで、他の値は同ページの Nutrient enum を参照する。

リクエスト body と応答の実例、通らなかった形の記録は `references/responses-write.md` の「create nutrition-log (実測)」「create の検証記録 (実測)」にある。body を組み立てるときに読む。

### update

登録済みの dataPoint を更新する。現状はサーバ側の 500 で機能しない。訂正は `batch-delete` で消して再 `create` する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- update users/me/dataTypes/nutrition-log/dataPoints/<id> --body='<JSON>'
```

| 引数            | 必須 | 意味                                                                        |
| --------------- | ---- | --------------------------------------------------------------------------- |
| 位置引数        | 必須 | dataPoint name                                                              |
| `--body`        | 必須 | 更新後の DataPoint の JSON (文字列)。`-` を指定すると標準入力から読む       |
| `--update-mask` | 任意 | 更新するフィールドをカンマ区切りで指定する (query の `updateMask` に載せる) |

注意は次のとおり。

- `PATCH <name>` で更新し、応答をそのまま標準出力へ出す。`--body` の JSON 検証は `create` と同じ。
- `nutrition-log` は、部分更新・全体更新・`--update-mask` の有無のいずれでも成功しない。`--update-mask` を付けると query パラメータ自体が 400 になり、外すと body によらず一律 500 になる。
- 他データ型や将来の API 更新で挙動が変わりうるため、実装 (`cli/update.ts`) は残してある。

失敗の実例と試した形は `references/responses-write.md` の「update (実測、失敗)」「update の検証記録 (実測)」にある。

### batch-delete

dataPoint を 1 件以上まとめて削除する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- batch-delete nutrition-log users/me/dataTypes/nutrition-log/dataPoints/<id1> users/me/dataTypes/nutrition-log/dataPoints/<id2>
```

| 引数     | 必須 | 意味                                                         |
| -------- | ---- | ------------------------------------------------------------ |
| 位置引数 | 必須 | dataType の後ろに、削除する dataPoint name を 1 つ以上並べる |

注意は次のとおり。

- `POST .../dataTypes/<dataType>/dataPoints:batchDelete` を `{"names": [...]}` で叩く。
- 応答 (`Operation`) をそのまま標準出力へ出す。`response` に `BatchDeleteDataPointsResponse` (削除した DataPoint の配列) が入る。応答の `done` が `false` の場合は標準エラーに警告を出す (応答自体は出力する。exit code は 0 のまま)。

応答の実例は `references/responses-write.md` の「batch-delete (実測)」にある。

## データ型とスコープ

出典: issue #77 (`gh issue view 77`)。

| データ              | identifier            | scope (`https://www.googleapis.com/auth/googlehealth` 配下)                                | 種別                      | filter で通るメンバー                                                                      | 書き込み                                                                                                                           |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------ | ------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 歩数                | `steps`               | `.activity_and_fitness.readonly` / `.activity_and_fitness.writeonly`                       | Interval (1 分)           | `interval.civil_start_time` (日付) / `interval.start_time` (RFC3339)                       | 未実測                                                                                                                             |
| Active Minutes      | `active-minutes`      | 同上                                                                                       | Interval (1 分)           | 同上                                                                                       | 未実測                                                                                                                             |
| Active Zone Minutes | `active-zone-minutes` | 同上                                                                                       | Interval                  | 未実測 (上と同じ扱いにしてある)                                                            | 未実測                                                                                                                             |
| 距離                | `distance`            | 同上                                                                                       | Interval (1 分)           | 同上 (steps と同じ)                                                                        | 未実測                                                                                                                             |
| 運動セッション      | `exercise`            | 同上                                                                                       | Session                   | `interval.civil_start_time` (日付) のみ。RFC3339 は 400                                    | 未実測                                                                                                                             |
| 総消費カロリー      | `total-calories`      | 同上                                                                                       | rollUp / dailyRollUp のみ | 対象外 (dailyRollUp は filter を使わない)                                                  | 未実測                                                                                                                             |
| 心拍                | `heart-rate`          | `.health_metrics_and_measurements.readonly` / `.health_metrics_and_measurements.writeonly` | Sample (1 秒)             | `sample_time.physical_time` (RFC3339 のみ)                                                 | 未実測                                                                                                                             |
| 睡眠                | `sleep`               | `.sleep.readonly` / `.sleep.writeonly`                                                     | Session                   | `interval.civil_end_time` (日付) / `interval.end_time` (RFC3339)。どちらも終了 (起床) 基準 | 未実測                                                                                                                             |
| 体重                | `weight`              | `.health_metrics_and_measurements.readonly` / `.health_metrics_and_measurements.writeonly` | Sample                    | `sample_time.physical_time` (RFC3339 のみ)。`--reconcile` は空になるため付けない           | 未実測                                                                                                                             |
| 体脂肪率            | `body-fat`            | `.health_metrics_and_measurements.readonly` / `.health_metrics_and_measurements.writeonly` | Sample                    | `sample_time.physical_time` (RFC3339 のみ)。`--reconcile` は空になるため付けない           | 未実測                                                                                                                             |
| 食事の記録          | `nutrition-log`       | `.nutrition.readonly` / `.nutrition.writeonly`                                             | Session                   | `interval.civil_start_time` (日付) のみ。RFC3339・終了基準はいずれも 400                   | `create` ・ `batch-delete` は可 (実測)。`update` は現状 500 で使えない (`references/responses-write.md` の「update (実測、失敗)」) |
| 食品マスタ          | `food`                | `.nutrition.readonly`                                                                      | Food                      | 未実測                                                                                     | 不可 (list/get のみの参照専用リソース)                                                                                             |

`pageSize` の既定は 1440・最大 10000。`exercise` と `sleep` は既定・最大とも 25。スクリプトはデータ型ごとに上限値を `pageSize` として付ける (interval・sample 型は 10000、`exercise`・`sleep` は 25)。ただし `heart-rate` は `pageSize` 未指定だと 50 件/ページになる。既定値は型によって公式リファレンスの記載と異なりうるため、スクリプトでは常に上限値を明示指定している。`nutrition-log` も Session 型だが `exercise`・`sleep` と異なり `pageSize=10000` が通った (`pageSize=25` は未検証)。

上表に無いデータ型も `datapoints --filter` (生指定) や `get` ・ `rollup` ・ `create` ・ `update` ・ `batch-delete` で扱える可能性がある。出典 (データ型一覧): <https://developers.google.com/health/data-types>

`--filter` に表に無い dataType・filter member を渡して 400 が返ったときは、`references/errors.md` の「filter のエラー理由の対応」でエラー理由を引く。

## エラー時の挙動

- 認可用を除く各コマンドと `/token` へのリクエストのいずれも、非 2xx レスポンス (429 を含む) は HTTP ステータスと生のレスポンスボディを stderr に出力し、exit code 1 で終了する。リトライしない。値を捏造しない。
- アクセストークンの更新 (refresh) に失敗した場合 (リフレッシュトークンの取り消し、取り込んだ OAuth client で取得していないトークンファイル等) は、リフレッシュトークンが失効している可能性がある旨と `npx --no --prefix "<scripts の絶対パス>" -- auth` での再認可が必要な旨 (localhost に届かない端末では `auth-url` と `token <code>`) を stderr に出力し、exit code 1 で終了する。再認可の手順は `references/setup.md` にある。
- 非 2xx の応答ボディの実例 (401・400・`invalid_grant`・`unauthorized_client`・403・429) は `references/errors.md` にある。

## 対象外

- loms-claw 側の組み込み (compose の環境変数、トークンファイルの置き場、system-prompt)。
- Health Planet (別 skill `healthplanet`)、筋トレメニュー管理、PFC やカロリーの推定 (bot 側)。
- プロフィール・ペアリング済みデバイス情報の取得・変更。
- Fitbit Web API・Google Fit (廃止済み)・Health Connect (端末内 API) を直接扱うこと。
