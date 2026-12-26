# Google Health のエラー応答の実例

非 2xx のレスポンスボディの実サンプル (401・400・`invalid_grant`・`unauthorized_client`・403・429) と、`--filter` の 400 のエラー理由の対応表を置く。
コマンドが非 2xx で終了したとき、エラーの原因を切り分けるときに読む。

## エラー応答 (非 2xx 全般)

401: 不正なアクセストークンを渡して `datapoints steps` と同じエンドポイントを curl で叩いた応答。コマンドは次のとおり。

```sh
curl -sS -w '\n%{http_code}\n' 'https://health.googleapis.com/v4/users/me/dataTypes/steps/dataPoints?pageSize=1' -H 'Authorization: Bearer invalid-token'
```

本文の後ろの `401` は `-w` が付けた HTTP ステータスで、本文ではない。

```json
{
  "error": {
    "code": 401,
    "message": "Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential. See https://developers.google.com/identity/sign-in/web/devconsole-project.",
    "status": "UNAUTHENTICATED"
  }
}
```

400: sleep の filter に開始基準の member (`sleep.interval.civil_start_time`、非対応) を使った際の応答。`fieldViolations` まで載せた。

```json
{
  "error": {
    "code": 400,
    "message": "Invalid data point filter: INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER, INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER.",
    "status": "INVALID_ARGUMENT",
    "details": [
      {
        "@type": "type.googleapis.com/google.rpc.ErrorInfo",
        "reason": "INVALID_DATA_POINT_FILTER",
        "domain": "health.googleapis.com",
        "metadata": {
          "detailedReasons": "INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER,INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER"
        }
      },
      {
        "@type": "type.googleapis.com/google.rpc.BadRequest",
        "fieldViolations": [
          {
            "field": "filter",
            "description": "Member 'sleep.interval.civil_start_time' is not supported for filtering. (at line 1, column 1)"
          },
          {
            "field": "filter",
            "description": "Member 'sleep.interval.civil_start_time' is not supported for filtering. (at line 1, column 53)"
          }
        ]
      }
    ]
  }
}
```

invalid_grant: OAuth token endpoint (`https://oauth2.googleapis.com/token`) に `refresh_token=bogus` (不正な値) を渡して叩いた応答。`datapoints`・`daily-rollup` のトークン更新失敗時もこの形で本文が返る。

```json
{
  "error": "invalid_grant",
  "error_description": "Bad Request"
}
```

unauthorized_client: `auth-setup` で OAuth client を取り込む前に取得したトークンファイルを `GOOGLE_HEALTH_TOKEN_PATH` で指す。アクセストークンの期限が切れた状態で `daily-rollup steps` を実行すると、トークン更新が HTTP 401 でこの本文を返す。取り込んだ client で認可し直したトークンファイルは、同じ手順で更新できる。コマンドは次のとおり。

```sh
GOOGLE_HEALTH_TOKEN_PATH=<取り込み前に取得してあったトークンファイル> bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/daily-rollup.ts" steps --from=2026-12-06 --to=2026-12-06
```

```json
{
  "error": "unauthorized_client",
  "error_description": "Unauthorized"
}
```

403: Google Health API を有効化する前に `datapoints steps` を実行した際の応答。コマンドは `bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/datapoints.ts" steps --from 2026-12-05 --to 2026-12-06`。`details` の 2 番目以降の要素は省略した。プロジェクト番号は `<project_number>` に置換してある。

```json
{
  "error": {
    "code": 403,
    "message": "Google Health API has not been used in project <project_number> before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/health.googleapis.com/overview?project=<project_number> then retry. If you enabled this API recently, wait a few minutes for the action to propagate to our systems and retry.",
    "status": "PERMISSION_DENIED",
    "details": [
      {
        "@type": "type.googleapis.com/google.rpc.ErrorInfo",
        "reason": "SERVICE_DISABLED",
        "domain": "googleapis.com",
        "metadata": {
          "consumer": "projects/<project_number>",
          "service": "health.googleapis.com",
          "containerInfo": "<project_number>",
          "serviceTitle": "Google Health API",
          "activationUrl": "https://console.developers.google.com/apis/api/health.googleapis.com/overview?project=<project_number>"
        }
      }
    ]
  }
}
```

429 (レート制限): 実サンプルは無い。公式にも JSON 形の記載が無い。body はそのまま stderr に出る。

## filter のエラー理由の対応

`datapoints --filter` に表に無い dataType・filter member を渡したときのエラー理由の対応。200 が返れば filter は受理されている (黙って無視はされない)。

| 状況                                                 | エラー理由 (`details[].metadata.detailedReasons`)     |
| ---------------------------------------------------- | ----------------------------------------------------- |
| dataType 自体が存在しない                            | 400 `INVALID_PARENT_DATA_TYPE_COLLECTION`             |
| filter member のプレフィックスが別の dataType        | 400 `INVALID_DATA_POINT_FILTER_COLLECTION_MISMATCH`   |
| filter member のプレフィックスがどの型にも一致しない | 400 `INVALID_DATA_POINT_FILTER_DATA_TYPE_RESTRICTION` |
| dataType は存在するがサブフィールドが存在しない      | 400 `INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER`      |

`hydration-log` は `hydration_log.interval.civil_start_time` で 200 になる。
