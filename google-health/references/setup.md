# Google Health の初回セットアップ

初回認可に必要な Personal mode の制約、Cloud Console の作業、`auth` ・ `auth-url` ・ `token` の手順と各出力の実例を置く。
トークンファイルが無いとき、再認可を促されたとき、`SERVICE_DISABLED` (HTTP 403) が返ったときに読む。

## Personal mode の制約

- 全スコープが Restricted。OAuth 同意画面の user type は Personal (Personal mode) を前提にする。Personal mode のアプリは OAuth app verification (審査) が不要で、ユーザ数上限と 7 日のトークン失効の対象外。出典: <https://support.google.com/cloud/answer/15549945> (2026-12-06 取得)
- Personal mode のプロジェクトはアプリを作成した Google アカウント 1 つだけに認可を限定する。別の Google アカウントで認可しようとすると `client_user_mismatch` エラーになる。出典: <https://support.google.com/cloud/answer/15549945> (2026-12-06 取得)
- Personal mode は新規アプリの設定時に 1 回だけ選べる。既存の External・Internal のアプリからは切り替えられないので、Personal mode のプロジェクトを新規に作る。出典: <https://support.google.com/cloud/answer/15549945> (2026-12-06 取得)

## Cloud Console での作業

Cloud Console での作業は次の 3 つで、いずれも人手で行う。

1. Personal mode の onboarding ページ <https://console.cloud.google.com/auth/overview/personal> からプロジェクトを作る。
2. Desktop app 型の OAuth client を作り、client_id と client_secret を得る。
3. `health.googleapis.com` (Google Health API) をそのプロジェクトで有効化する。有効化の前に API を呼ぶと HTTP 403 (`SERVICE_DISABLED`) が返る。実サンプルは `references/errors.md` の「エラー応答 (非 2xx 全般)」節にある。

Data Access への googlehealth スコープの登録は不要。既定の 8 スコープの名前は下の「auth (主)」節の既定スコープ、または「データ型とスコープ」表にある。Desktop app 型 client は redirect URI の登録も不要。

## auth (主)

`auth` は認可 URL の表示と、`http://localhost:8765` (既定 port) での認可コードの受信・交換・保存を 1 コマンドで行う。ブラウザが実行環境の localhost に届く場合 (WSL2 なら Windows 側のブラウザから届く) に使う。

```sh
GOOGLE_HEALTH_CLIENT_ID=<client_id> \
  GOOGLE_HEALTH_CLIENT_SECRET=<client_secret> \
  GOOGLE_HEALTH_TOKEN_PATH=<トークンファイルの絶対パス> \
  npx --no --prefix "<scripts の絶対パス>" -- auth
```

1. 標準出力に認可 URL、標準エラーに「ブラウザで開いて認可すること」の案内を出す。URL をユーザに提示し、ブラウザで開いてログイン・認可してもらう。
2. 認可後 `http://localhost:8765/?code=...` へリダイレクトされ、`auth` がそれを受信して自動でトークン交換・保存まで行い、ブラウザには「認可完了。このタブは閉じてよい」の HTML を返して終了する (exit 0)。
3. 認可がエラーだった場合 (`?error=...`) は標準エラーにエラー内容を出し、ブラウザには 400 の HTML を返して終了する (exit 1)。5 分以内に応答が無ければタイムアウトとして exit 1 になる。
4. 既定スコープは `activity_and_fitness` ・ `health_metrics_and_measurements` ・ `sleep` ・ `nutrition` の readonly・writeonly 計 8 種。絞る・広げる場合は `--scope` を繰り返し指定する (`-s <scope> -s <scope> ...`)。
5. `--port` (既定 8765) で待ち受け port を変えられる (`npx --no --prefix "<scripts の絶対パス>" -- auth --port <n>`)。Desktop app 型 client は redirect URI の登録が不要なので、port を変えても Cloud Console での作業は無い。

成功するとトークンファイル (`GOOGLE_HEALTH_TOKEN_PATH`) に `access_token` ・ `expires_in` ・ `refresh_token` ・ `scope` ・ `token_type` ・ `obtained_at` を書き込む。`obtained_at` は RFC3339 形式の UTC で、ファイルのパーミッションは 0o600。トークン自体は標準出力に出さない。標準出力には認可 URL の行を出し、成功時にはその後に次を出す。

実測 (2026-12-06 取得): `auth` の標準出力のうち、成功時の出力。`token_path` のホームディレクトリ名は `<user>` に置換してある。取得コマンドは次のとおり。

```sh
GOOGLE_HEALTH_CLIENT_ID=<client_id> GOOGLE_HEALTH_CLIENT_SECRET=<client_secret> GOOGLE_HEALTH_TOKEN_PATH=<トークンファイルの絶対パス> npx --no --prefix "<scripts の絶対パス>" -- auth
```

```json
{
  "token_path": "/home/<user>/.local/state/google-health/token-personal.json"
}
```

実際のトークンファイルの構造 (`access_token` ・ `refresh_token` の値は `<masked>` に置換、他は実物、2026-12-06 取得)。上の `auth` の実行で保存されたファイルで、表示に使ったコマンドは次のとおり。

```sh
jq '.access_token="<masked>" | .refresh_token="<masked>"' <トークンファイルの絶対パス>
```

```jsonc
{
  "access_token": "<masked>",
  "expires_in": 3599,
  "refresh_token": "<masked>",
  "scope": "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly https://www.googleapis.com/auth/googlehealth.activity_and_fitness.writeonly https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.writeonly https://www.googleapis.com/auth/googlehealth.nutrition.readonly https://www.googleapis.com/auth/googlehealth.sleep.readonly https://www.googleapis.com/auth/googlehealth.nutrition.writeonly https://www.googleapis.com/auth/googlehealth.sleep.writeonly https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
  "token_type": "Bearer",
  "obtained_at": "2026-12-06T02:12:52.409Z"
}
```

`/token` (authorization_code 交換) の応答のキーと型は次の 5 つ。`refresh_token_expires_in` は含まれない。この応答の 5 キーを `toStoredToken` がそのまま写し、スクリプトが保存時に付ける `obtained_at` を足して保存したものが、上のトークンファイルの実例である。`obtained_at` は応答のキーではない。

| キー            | 型     | 備考                   |
| --------------- | ------ | ---------------------- |
| `access_token`  | string |                        |
| `expires_in`    | number | 3599                   |
| `refresh_token` | string |                        |
| `scope`         | string | 8 スコープの空白区切り |
| `token_type`    | string | `Bearer`               |

次はアクセストークンの更新 (`grant_type=refresh_token`) の応答の実サンプルで、`lib/oauth.ts` の `refreshToken` がパースする。取得日は 2026-12-06 で、`access_token` の値は `<masked>` に置換し、他は実物である。応答に `refresh_token` と `refresh_token_expires_in` は含まれず、`applyRefresh` は前回の `refresh_token` を引き継ぐ。取得に使ったリクエストを `curl` で書くと次のとおり。

```sh
curl -sS https://oauth2.googleapis.com/token \
  -d client_id=<client_id> \
  -d client_secret=<client_secret> \
  -d grant_type=refresh_token \
  -d refresh_token=<refresh_token>
```

```json
{
  "access_token": "<masked>",
  "expires_in": 3599,
  "scope": "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly https://www.googleapis.com/auth/googlehealth.activity_and_fitness.writeonly https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.writeonly https://www.googleapis.com/auth/googlehealth.nutrition.readonly https://www.googleapis.com/auth/googlehealth.sleep.readonly https://www.googleapis.com/auth/googlehealth.nutrition.writeonly https://www.googleapis.com/auth/googlehealth.sleep.writeonly https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
  "token_type": "Bearer"
}
```

## auth-url + token (退路)

ブラウザが実行環境の localhost に届かない端末 (SSH 先・コンテナ内等) で認可した場合の退路。`auth-url` で組み立てた URL をブラウザで開くと `http://localhost:8765/?code=...` へのリダイレクトで接続失敗ページになるが、アドレスバーに残った URL から `code` パラメータの値を取り出し、`token` コマンドへ渡す。

1. `auth-url` で認可 URL を組み立てる (`GOOGLE_HEALTH_CLIENT_ID` のみ必要)。`--port` (既定 8765) で redirect_uri の port を変えられ、変えた場合は次の `token` にも同じ `--port` を渡す。

   ```sh
   GOOGLE_HEALTH_CLIENT_ID=<client_id> \
     npx --no --prefix "<scripts の絶対パス>" -- auth-url
   ```

2. 出力された URL をユーザに提示し、ブラウザで開いてログイン・認可してもらう。認可後 `http://localhost:8765/?code=...` へのリダイレクトで接続失敗ページになるので、アドレスバーの `code` パラメータの値をユーザから受け取る。
3. 認可コードを `token` コマンドへ渡す。

   ```sh
   GOOGLE_HEALTH_CLIENT_ID=<client_id> \
     GOOGLE_HEALTH_CLIENT_SECRET=<client_secret> \
     GOOGLE_HEALTH_TOKEN_PATH=<トークンファイルの絶対パス> \
     npx --no --prefix "<scripts の絶対パス>" -- token <認可コード>
   ```

   成功するとトークンファイル (`GOOGLE_HEALTH_TOKEN_PATH`) に `access_token` ・ `expires_in` ・ `refresh_token` ・ `scope` ・ `token_type` ・ `obtained_at` を書き込む (構造は「auth (主)」節のトークンファイルの実例を参照)。`obtained_at` は RFC3339 形式の UTC で、ファイルのパーミッションは 0o600。標準出力へは次を返し、トークン自体は出力しない。

   実測 (2026-12-06 取得): `token --port 8766 <認可コード>` の標準出力。`token_path` のホームディレクトリ名は `<user>` に置換してある。取得コマンドは次のとおり。

   ```sh
   GOOGLE_HEALTH_CLIENT_ID=<client_id> GOOGLE_HEALTH_CLIENT_SECRET=<client_secret> GOOGLE_HEALTH_TOKEN_PATH=<トークンファイルの絶対パス> npx --no --prefix "<scripts の絶対パス>" -- token --port 8766 <認可コード>
   ```

   ```json
   {
     "token_path": "/home/<user>/.local/state/google-health/token-personal.json",
     "expires_in": 3599,
     "obtained_at": "2026-12-06T02:08:41.039Z"
   }
   ```

   `auth-url` で `--port` を変えた場合は `token` にも同じ `--port` を渡す。
