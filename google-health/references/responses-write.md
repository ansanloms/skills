# Google Health の書き込み系レスポンスの実例

`create` ・ `update` ・ `batch-delete` の実サンプルと、body の形・失敗の記録を置く。
書き込み系コマンドを使うとき、`create` の body を組み立てるとき、`update` が失敗したときに読む。

公開リポジトリのため、サンプル中の値・ID・日時はダミー値に置き換えている。構造と型は実物のまま。

次のサンプルは、いずれも CLI の実出力。コマンドは `bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/<サブコマンド>.ts"` の形で示す。

## create nutrition-log (公式ドキュメント掲載の例)

出典: <https://developers.google.com/health/endpoints> (「Log a food item」)。これはリクエスト body の例。公式ドキュメントに応答例は無い。CLI の応答は次節「create nutrition-log」を参照。

```json
{
  "nutritionLog": {
    "interval": {
      "startTime": "2026-06-16T12:00:00Z",
      "endTime": "2026-06-16T12:30:00Z"
    },
    "foodDisplayName": "Banana",
    "mealType": "LUNCH",
    "energy": { "kcal": 105 },
    "totalCarbohydrate": { "grams": 27 },
    "totalFat": { "grams": 0.3 }
  }
}
```

`energy` ・ `totalCarbohydrate` ・ `totalFat` のキー名はこの例のとおり。`nutrients[]` の量のキーは次の「create nutrition-log」を参照。

## create nutrition-log

コマンド: `bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/create.ts" nutrition-log --body '<下記のリクエスト body>'`。

リクエスト body は次のとおり。`energy` ・ `totalCarbohydrate` ・ `totalFat` は公式例と同じ形で、`nutrients[]` の量は `quantity.grams`。`interval` には `startUtcOffset`/`endUtcOffset` を付けて JST を明示した。

```json
{
  "nutritionLog": {
    "interval": {
      "startTime": "2026-01-01T12:00:00+09:00",
      "endTime": "2026-01-01T12:20:00+09:00",
      "startUtcOffset": "32400s",
      "endUtcOffset": "32400s"
    },
    "mealType": "LUNCH",
    "foodDisplayName": "サンプル食事",
    "energy": { "kcal": 400 },
    "totalCarbohydrate": { "grams": 50 },
    "totalFat": { "grams": 10 },
    "nutrients": [{ "nutrient": "PROTEIN", "quantity": { "grams": 20 } }]
  }
}
```

応答 (`Operation`) は次のとおり。`startTime`/`endTime` は UTC (`Z`) に正規化されるが、`civilStartTime`/`civilEndTime` は指定した `+09:00` の暦日時刻になる。

```json
{
  "done": true,
  "response": {
    "@type": "type.googleapis.com/google.devicesandservices.health.v4.DataPoint",
    "name": "users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>",
    "dataSource": {
      "recordingMethod": "UNKNOWN",
      "application": {
        "googleWebClientId": "<CLIENT_ID>.apps.googleusercontent.com"
      },
      "platform": "GOOGLE_WEB_API"
    },
    "nutritionLog": {
      "interval": {
        "startTime": "2026-01-01T03:00:00Z",
        "startUtcOffset": "32400s",
        "endTime": "2026-01-01T03:20:00Z",
        "endUtcOffset": "32400s",
        "civilStartTime": {
          "date": { "year": 2026, "month": 1, "day": 1 },
          "time": { "hours": 12 }
        },
        "civilEndTime": {
          "date": { "year": 2026, "month": 1, "day": 1 },
          "time": { "hours": 12, "minutes": 20 }
        }
      },
      "nutrients": [{ "quantity": { "grams": 20 }, "nutrient": "PROTEIN" }],
      "energy": { "kcal": 400 },
      "totalCarbohydrate": { "grams": 50 },
      "totalFat": { "grams": 10 },
      "mealType": "LUNCH",
      "foodDisplayName": "サンプル食事"
    }
  }
}
```

公式との差と 400 は下の「create の補足」を参照。

## create の補足

公式リファレンスは `interval` の `startUtcOffset`/`endUtcOffset` を Required としている。出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints>

公式は Required とするが、両フィールドを省いて `+09:00` 付きの `startTime`/`endTime` だけを渡した body も通る。指示としては付ける (SKILL.md の `create` を参照)。

`startTime` と `endTime` が同一時刻だと 400 (`INVALID_TIME_RANGE`) になる。メッセージは「Data point start time must be strictly earlier than end time」。

`nutrients[]` の量は `quantity.grams` が正しい形で、次の形はいずれも `Unknown name` になって通らない。

- `nutrients[0]` 直下に `"grams"`: `Unknown name "grams"`
- `nutrients[0]` 直下に `"value"` と `"unit"`: どちらも `Unknown name`
- `nutrients[0]` 直下に `"amount"`: `Unknown name`
- `quantity.weightGrams`: `Unknown name`

## update (失敗)

コマンド: 次の `create` で `users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>` を作成し、続けて `update` を実行した。

```sh
bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/create.ts" nutrition-log --body '{"nutritionLog": {"interval": {"startTime": "2026-10-13T03:00:00+09:00", "endTime": "2026-10-13T03:20:00+09:00"}, "mealType": "SNACK", "foodDisplayName": "サンプル食事 (update 試行)", "energy": {"kcal": 100}}}'
bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/update.ts" users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID> --body '{"nutritionLog": {"energy": {"kcal": 120}}}'
```

標準エラーに `PATCH <URL> 失敗 (HTTP 500): ` に続けて応答ボディが出力され、exit code 1 で終了する。応答ボディ (500) は次のとおり。

```json
{
  "error": {
    "code": 500,
    "message": "Internal error encountered.",
    "status": "INTERNAL"
  }
}
```

## update の試した形

`nutrition-log` に対しては、部分更新・全体更新・`--update-mask` の有無のいずれの組み合わせでも成功しなかった。部分更新は `{"nutritionLog": {"energy": {"kcal": 520}}}` のような body、全体更新は `interval` を含むフルの body で試した。`--update-mask` は query パラメータ自体が `Unknown name "updateMask": Cannot bind query parameter` で 400 になる。`update-mask` を外した場合は、body の内容によらず一律 500 (`Internal error encountered.`/`An internal error occurred.`) になる。

body を `{"dataPoint": {...}}` で包むと `Unknown name "dataPoint"` になる。

## batch-delete

コマンド (上記の記録を削除) は次のとおり。

```sh
bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/batch-delete.ts" nutrition-log users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>
```

応答は `Operation` で、`response` に `BatchDeleteDataPointsResponse` (削除した `DataPoint` の配列。要素の形は `get` と同じ) が入る。

```json
{
  "done": true,
  "response": {
    "@type": "type.googleapis.com/google.devicesandservices.health.v4.BatchDeleteDataPointsResponse",
    "dataPoints": [
      {
        "name": "users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>",
        "dataSource": {
          "recordingMethod": "UNKNOWN",
          "application": {
            "googleWebClientId": "<CLIENT_ID>.apps.googleusercontent.com"
          },
          "platform": "GOOGLE_WEB_API"
        },
        "nutritionLog": {
          "interval": {
            "startTime": "2026-01-01T03:00:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T03:20:00Z",
            "endUtcOffset": "32400s",
            "civilStartTime": {
              "date": { "year": 2026, "month": 1, "day": 1 },
              "time": { "hours": 12 }
            },
            "civilEndTime": {
              "date": { "year": 2026, "month": 1, "day": 1 },
              "time": { "hours": 12, "minutes": 20 }
            }
          },
          "nutrients": [{ "quantity": { "grams": 20 }, "nutrient": "PROTEIN" }],
          "energy": { "kcal": 400 },
          "totalCarbohydrate": { "grams": 50 },
          "totalFat": { "grams": 10 },
          "mealType": "LUNCH",
          "foodDisplayName": "サンプル食事"
        }
      }
    ]
  }
}
```

削除後の `get`: `bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/cli/get.ts" users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>`。標準エラーに `<URL> 取得失敗 (HTTP 404): ` に続けて応答ボディが出力され、exit code 1 で終了する。応答ボディ (404) は次のとおり。

```json
{
  "error": {
    "code": 404,
    "message": "The requested resource was not found. Please refer to the Google Health API developer documentation for guidance and support.",
    "status": "NOT_FOUND",
    "details": [
      {
        "@type": "type.googleapis.com/google.rpc.ErrorInfo",
        "reason": "RESOURCE_NOT_FOUND",
        "domain": "health.googleapis.com"
      }
    ]
  }
}
```
