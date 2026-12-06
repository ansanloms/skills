# Google Health の書き込み系レスポンスの実例

`create` ・ `update` ・ `batch-delete` の実サンプルと、body の形・失敗の検証記録を置く。
書き込み系コマンドを使うとき、`create` の body を組み立てるとき、`update` が失敗したときに読む。

公開リポジトリのため、サンプル中の測定値・ID・日時はダミー値に置き換えている。構造と型は実測のまま。

次のサンプルは、いずれも現行のコマンド `npx --no --prefix "<scripts の絶対パス>" -- <サブコマンド>` で実測したもの。`create nutrition-log` ・ `update` ・ `batch-delete` のサンプルは 2026-10-13 に取得した。テスト用の記録を作成し、検証後に `batch-delete` で削除した。削除後の `datapoints nutrition-log` で残存なしを確認済み。

## create nutrition-log (公式ドキュメント掲載の例)

出典: <https://developers.google.com/health/endpoints> (「Log a food item」、2026-09-27 参照)。これはリクエスト body の例。公式ドキュメントに応答例は無い。実測の応答は次節「create nutrition-log (実測)」を参照。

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

`energy` ・ `totalCarbohydrate` ・ `totalFat` のキー名はこの例のとおりで通る。`nutrients[]` の量のキーは次の「create nutrition-log (実測)」で確定した。

## create nutrition-log (実測)

取得コマンド (2026-10-13 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- create nutrition-log --body '<下記のリクエスト body>'`。テスト用の記録で、確認後に `batch-delete` で削除済み。

リクエスト body は次のとおり。`energy` ・ `totalCarbohydrate` ・ `totalFat` は公式例と同じ形で、`nutrients[]` の量は `quantity.grams` で通ることを実測で確認した。`interval` には `startUtcOffset`/`endUtcOffset` を付けて JST を明示した。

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
    "foodDisplayName": "テスト記録 (skill 検証、削除予定)",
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
      "foodDisplayName": "テスト記録 (skill 検証、削除予定)"
    }
  }
}
```

通らなかった形は下の「create の検証記録 (実測)」を参照。

## create の検証記録 (実測)

`interval` の `startUtcOffset`/`endUtcOffset` を省き、`+09:00` 付きの `startTime`/`endTime` だけを渡した body も通った (2026-10-13 実測。取得コマンドは下の「update (実測、失敗)」にある)。ただし公式リファレンスは両フィールドを Required としている。出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints> (2026-12-06 取得)

`nutrition-log` の body の形 (2026-09-27 実測、サンプルは上の「create nutrition-log (実測)」): `nutritionLog.energy` ・ `totalCarbohydrate` ・ `totalFat` は公式例どおり `{"kcal": <数値>}` ・ `{"grams": <数値>}` で通る。`nutrients[]` は `{"nutrient": "<enum 名、例 PROTEIN>", "quantity": {"grams": <数値>}}` (`quantity` の型は `WeightQuantity`。エラーメッセージから型名が判明した)。`interval` に `startUtcOffset`/`endUtcOffset` (JST なら `"32400s"`) を足すか、`startTime`/`endTime` 自体を `+09:00` のようなオフセット付き RFC3339 で渡すと、応答の `startTime`/`endTime` は UTC (`Z`) に正規化されるが `civilStartTime`/`civilEndTime` は指定したオフセットの暦日時刻になる。

`mealType` は公式リファレンスの enum: `MEAL_TYPE_UNSPECIFIED` ・ `BREAKFAST` ・ `LUNCH` ・ `DINNER` ・ `SNACK` (出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints#DataPoint>)。実測済みは `LUNCH` と `SNACK`。`nutrients[].nutrient` は実測済みが `PROTEIN` のみで、他の値は同ページの Nutrient enum を参照する。

`interval` は `startTime` が `endTime` より厳密に前でなければならない。同一時刻を指定すると 400 (`INVALID_TIME_RANGE`、メッセージ「Data point start time must be strictly earlier than end time」、2026-09-27 実測) になる。単一時点の食事を記録する場合も、20 分程度の短い幅を持たせる。

通らなかった `nutrients[]` の量の形は次のとおり (いずれも 2026-09-27 実測)。正しい形は `quantity.grams` (上記の確定した形を参照)。

- `nutrients[0]` 直下に `"grams"`: `Unknown name "grams"`
- `nutrients[0]` 直下に `"value"`+`"unit"`: どちらも `Unknown name`
- `nutrients[0]` 直下に `"amount"`: `Unknown name`
- `quantity.weightGrams`: `Unknown name`

## update (実測、失敗)

取得コマンド (2026-10-13 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- create nutrition-log --body '{"nutritionLog": {"interval": {"startTime": "2026-10-13T03:00:00+09:00", "endTime": "2026-10-13T03:20:00+09:00"}, "mealType": "SNACK", "foodDisplayName": "テスト記録 (update 検証、削除予定)", "energy": {"kcal": 100}}}'` で `users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>` を作成し、`npx --no --prefix "<scripts の絶対パス>" -- update users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID> --body '{"nutritionLog": {"energy": {"kcal": 120}}}'` を実行した。今回も成功する形を確認できなかった。詳細と試した形は「サブコマンド」節の `update` の説明を参照。標準エラーに `PATCH <URL> 失敗 (HTTP 500): ` に続けて応答ボディが出力され、exit code 1 で終了する。応答ボディ (500) は次のとおり。

```json
{
  "error": {
    "code": 500,
    "message": "Internal error encountered.",
    "status": "INTERNAL"
  }
}
```

検証後、`npx --no --prefix "<scripts の絶対パス>" -- batch-delete nutrition-log users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>` で作成した記録を削除し、`npx --no --prefix "<scripts の絶対パス>" -- datapoints nutrition-log --from 2026-10-13 --to 2026-10-14` で残存なし (`{"dataPoints":[]}`) を確認した。

## update の検証記録 (実測)

2026-09-27 実測: `nutrition-log` に対しては、部分更新・全体更新・`--update-mask` の有無のいずれの組み合わせでも成功しなかった。部分更新は `{"nutritionLog": {"energy": {"kcal": 520}}}` のような body、全体更新は `interval` を含むフルの body で試した。`--update-mask` は query パラメータ自体が `Unknown name "updateMask": Cannot bind query parameter` で 400 になる。`update-mask` を外した場合は、body の内容によらず一律 500 (`Internal error encountered.`/`An internal error occurred.`) になる。

`nutritionLog` を最上位に置く形のデータ自体は、create と同じ経路で受理されている。`{"dataPoint": {...}}` のように包むと `Unknown name "dataPoint"` になるため、トップレベルが `DataPoint` 自体であることは確認済み。したがって、サーバ側の不具合、または現時点で `nutrition-log` の PATCH が未対応と見られる。他データ型・将来の API 更新で挙動が変わりうるため、実装 (`cli/update.ts`) はそのまま残してある。

## batch-delete (実測)

取得コマンド (2026-10-13 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- batch-delete nutrition-log users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>` (上記の記録を削除)。応答は `Operation` で、`response` に `BatchDeleteDataPointsResponse` (削除した `DataPoint` の配列。要素の形は `get` と同じ) が入る。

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
          "foodDisplayName": "テスト記録 (skill 検証、削除予定)"
        }
      }
    ]
  }
}
```

削除後の `get` (2026-10-13 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- get users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>`。標準エラーに `<URL> 取得失敗 (HTTP 404): ` に続けて応答ボディが出力され、exit code 1 で終了する。応答ボディ (404) は次のとおり。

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

## batch-delete の検証記録 (実測)

`POST .../dataTypes/<dataType>/dataPoints:batchDelete` の body `{"names": [...]}` の形は 2026-09-27 実測 (`nutrition-log`) で確認済み。
