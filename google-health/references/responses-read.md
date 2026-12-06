# Google Health の読み取り系レスポンスの実例

`datapoints` ・ `daily-rollup` ・ `get` の実サンプル (sleep・steps・exercise・heart-rate・weight・body-fat 等) と、データ源・filter の検証記録を置く。
読み取り系コマンドの出力をパースするとき、filter やデータ源の挙動の根拠を確かめるときに読む。

節の一覧は次のとおり。

- 実サンプル (`datapoints`):「datapoints sleep --reconcile (公式ドキュメント掲載の例)」「datapoints sleep --reconcile (実測)」「datapoints sleep (--reconcile 無し、実測)」「datapoints steps・active-minutes・distance (実測)」「datapoints exercise (実測)」「datapoints heart-rate (実測)」「datapoints weight (実測)」「datapoints body-fat (実測)」「datapoints nutrition-log (実測)」
- 実サンプル (`daily-rollup` ・ `get`):「daily-rollup total-calories (実測)」「daily-rollup steps (実測)」「get (実測)」
- 検証記録:「データ源の検証記録 (実測)」「filter の検証記録 (実測)」「daily-rollup・rollup の検証記録 (実測)」

公開リポジトリのため、サンプル中の測定値・ID・日時はダミー値に置き換えている。構造と型は実測のまま。

次のサンプルは、いずれも現行のコマンド `npx --no --prefix "<scripts の絶対パス>" -- <サブコマンド>` で実測したもの。`datapoints` ・ `daily-rollup` の各サンプル (sleep・steps・active-minutes・distance・exercise・heart-rate・weight・body-fat・total-calories・daily-rollup steps) は 2026-10-12 に取得した。`get` ・ `datapoints nutrition-log` のサンプルは 2026-10-13 に取得した。この 2 つは、`create` で登録したテスト用の記録を読んだもので、記録は検証後に `batch-delete` で削除した。削除後の `datapoints nutrition-log` で残存なしを確認済み。

## datapoints sleep --reconcile (公式ドキュメント掲載の例)

出典: <https://developers.google.com/health/endpoints> (2026-09-26 取得。stages 配列等は省略)。

```json
{
  "dataPoints": [
    {
      "name": "users/2515055256096816351/dataTypes/sleep/dataPoints/2724123844716220216",
      "dataSource": {
        "recordingMethod": "DERIVED",
        "device": { "displayName": "Charge 6" },
        "platform": "FITBIT"
      },
      "sleep": {
        "interval": {
          "startTime": "2026-03-03T20:57:30Z",
          "startUtcOffset": "0s",
          "endTime": "2026-03-04T04:41:30Z",
          "endUtcOffset": "0s"
        },
        "type": "STAGES",
        "summary": {
          "minutesAsleep": "407",
          "minutesAwake": "57",
          "stagesSummary": [{ "type": "DEEP", "minutes": "114", "count": "10" }]
        }
      }
    }
  ],
  "nextPageToken": ""
}
```

## datapoints sleep --reconcile (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints sleep --from 2026-09-23 --to 2026-09-27 --reconcile` (Pixel Watch 4)。6 件中 1 件目。`stages` は全 13 件中先頭 2 件、`shortAwakenings` は全 11 件中先頭 1 件に絞った。2026-09-26 の取得では `summary.stagesSummary` に同じ内訳が重複して現れたが、2026-10-12 の再測定では重複は無かった。重複の有無は再現しないため、`stagesSummary` の件数に依存した処理を書かない。

```jsonc
{
  "dataPoints": [
    {
      "dataPointName": "users/<USER_ID>/dataTypes/sleep/dataPoints/<DATA_POINT_ID>",
      "sleep": {
        "interval": {
          "startTime": "2026-01-01T00:00:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T04:00:00Z",
          "endUtcOffset": "32400s"
        },
        "type": "STAGES",
        "stages": [
          {
            "startTime": "2026-01-01T00:00:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T00:10:00Z",
            "endUtcOffset": "32400s",
            "type": "AWAKE",
            "createTime": "2026-01-01T04:10:00.000000Z",
            "updateTime": "2026-01-01T04:10:00.000000Z"
          },
          {
            "startTime": "2026-01-01T00:10:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T00:25:00Z",
            "endUtcOffset": "32400s",
            "type": "LIGHT",
            "createTime": "2026-01-01T04:10:00.000000Z",
            "updateTime": "2026-01-01T04:10:00.000000Z"
          }
          // 全 13 件中先頭 2 件に絞った。以下省略。
        ],
        "metadata": {
          "stagesStatus": "SUCCEEDED",
          "processed": true,
          "mainSleep": true
        },
        "summary": {
          "minutesInSleepPeriod": "240",
          "minutesAfterWakeUp": "0",
          "minutesToFallAsleep": "0",
          "minutesAsleep": "230",
          "minutesAwake": "10",
          "stagesSummary": [
            { "type": "AWAKE", "minutes": "10", "count": "1" },
            { "type": "LIGHT", "minutes": "120", "count": "6" },
            { "type": "DEEP", "minutes": "50", "count": "3" },
            { "type": "REM", "minutes": "60", "count": "3" }
          ]
        },
        "createTime": "2026-01-01T04:10:00.000000Z",
        "updateTime": "2026-01-01T10:00:00.000000Z",
        "shortAwakenings": [
          {
            "startTime": "2026-01-01T00:12:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T00:13:00Z",
            "endUtcOffset": "32400s",
            "type": "LIGHT"
          }
          // 全 11 件中先頭 1 件に絞った。以下省略。
        ]
      }
    }
    // 全 6 件中 1 件目のみ掲載。
  ]
}
```

## datapoints sleep (--reconcile 無し、実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints sleep --from 2026-09-23 --to 2026-09-27` (Pixel Watch 4)。6 件中 1 件目 (`--reconcile` 版と同じ睡眠記録)。`stages` は全 13 件中先頭 2 件、`shortAwakenings` は全 11 件中先頭 1 件に絞った。CLI の実出力は `{"dataPoints": [...]}` の形で `nextPageToken` は含まない。

```jsonc
{
  "dataPoints": [
    {
      "name": "users/<USER_ID>/dataTypes/sleep/dataPoints/<DATA_POINT_ID>",
      "dataSource": {
        "recordingMethod": "DERIVED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "sleep": {
        "interval": {
          "startTime": "2026-01-01T00:00:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T04:00:00Z",
          "endUtcOffset": "32400s"
        },
        "type": "STAGES",
        "stages": [
          {
            "startTime": "2026-01-01T00:00:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T00:10:00Z",
            "endUtcOffset": "32400s",
            "type": "AWAKE",
            "createTime": "2026-01-01T04:10:00.000000Z",
            "updateTime": "2026-01-01T04:10:00.000000Z"
          },
          {
            "startTime": "2026-01-01T00:10:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T00:25:00Z",
            "endUtcOffset": "32400s",
            "type": "LIGHT",
            "createTime": "2026-01-01T04:10:00.000000Z",
            "updateTime": "2026-01-01T04:10:00.000000Z"
          }
          // 全 13 件中先頭 2 件に絞った。以下省略。
        ],
        "metadata": {
          "stagesStatus": "SUCCEEDED",
          "processed": true,
          "mainSleep": true
        },
        "summary": {
          "minutesInSleepPeriod": "240",
          "minutesAfterWakeUp": "0",
          "minutesToFallAsleep": "0",
          "minutesAsleep": "230",
          "minutesAwake": "10",
          "stagesSummary": [
            { "type": "AWAKE", "minutes": "10", "count": "1" },
            { "type": "LIGHT", "minutes": "120", "count": "6" },
            { "type": "DEEP", "minutes": "50", "count": "3" },
            { "type": "REM", "minutes": "60", "count": "3" }
          ]
        },
        "createTime": "2026-01-01T04:10:00.000000Z",
        "updateTime": "2026-01-01T10:00:00.000000Z",
        "shortAwakenings": [
          {
            "startTime": "2026-01-01T00:12:00Z",
            "startUtcOffset": "32400s",
            "endTime": "2026-01-01T00:13:00Z",
            "endUtcOffset": "32400s",
            "type": "LIGHT"
          }
          // 全 11 件中先頭 1 件に絞った。以下省略。
        ]
      }
    }
    // 全 6 件中 1 件目のみ掲載。
  ]
}
```

## datapoints steps・active-minutes・distance (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints steps --from 2026-09-25 --to 2026-09-26` (466 件中先頭 2 件)、`npx --no --prefix "<scripts の絶対パス>" -- datapoints active-minutes --from 2026-09-25 --to 2026-09-26` (216 件中先頭 1 件)、`npx --no --prefix "<scripts の絶対パス>" -- datapoints distance --from 2026-09-25 --to 2026-09-26` (466 件中先頭 1 件)。いずれも Pixel Watch 4、CLI の実出力 (`{"dataPoints": [...]}` の形で `nextPageToken` は含まない)。`civilStartTime`/`civilEndTime` は filter に `civil_start_time` (日付形式) を使ったときも常に付いてくる。2026-09-26 の取得では steps・distance が 326 件だったが、同じ期間でも 2026-10-12 の再測定では 466 件になった (増えた原因は未確認)。

```jsonc
// steps
{
  "dataPoints": [
    {
      "dataSource": {
        "recordingMethod": "PASSIVELY_MEASURED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "steps": {
        "interval": {
          "startTime": "2026-01-01T14:58:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T14:59:00Z",
          "endUtcOffset": "32400s",
          "civilStartTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 58 }
          },
          "civilEndTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 59 }
          }
        },
        "count": "5"
      }
    },
    {
      "dataSource": {
        "recordingMethod": "PASSIVELY_MEASURED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "steps": {
        "interval": {
          "startTime": "2026-01-01T14:57:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T14:58:00Z",
          "endUtcOffset": "32400s",
          "civilStartTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 57 }
          },
          "civilEndTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 58 }
          }
        },
        "count": "40"
      }
    }
    // 全 466 件中先頭 2 件に絞った。以下省略。
  ]
}
```

```jsonc
// active-minutes
{
  "dataPoints": [
    {
      "dataSource": {
        "recordingMethod": "DERIVED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "activeMinutes": {
        "interval": {
          "startTime": "2026-01-01T14:59:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T15:00:00Z",
          "endUtcOffset": "32400s",
          "civilStartTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 59 }
          },
          "civilEndTime": {
            "date": { "year": 2026, "month": 1, "day": 2 },
            "time": {}
          }
        },
        "activeMinutesByActivityLevel": [
          { "activityLevel": "LIGHT", "activeMinutes": "1" }
        ]
      }
    }
    // 全 216 件中先頭 1 件に絞った。以下省略。
  ]
}
```

```jsonc
// distance
{
  "dataPoints": [
    {
      "dataSource": {
        "recordingMethod": "PASSIVELY_MEASURED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "distance": {
        "interval": {
          "startTime": "2026-01-01T14:58:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T14:59:00Z",
          "endUtcOffset": "32400s",
          "civilStartTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 58 }
          },
          "civilEndTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 23, "minutes": 59 }
          }
        },
        "millimeters": "1000"
      }
    }
    // 全 466 件中先頭 1 件に絞った。以下省略。
  ]
}
```

## datapoints exercise (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints exercise --from 2026-09-19 --to 2026-09-26` (Pixel Watch 4)。CLI の実出力 (`{"dataPoints": [...]}` の形で `nextPageToken` は含まない)。全 26 件のうち `exerciseType` が異なる先頭 2 件 (`CARDIO_WORKOUT`・`WEIGHTLIFTING`) を掲載した。`metricsSummary` はそのまま残した。

```jsonc
{
  "dataPoints": [
    {
      "name": "users/<USER_ID>/dataTypes/exercise/dataPoints/<DATA_POINT_ID_1>",
      "dataSource": {
        "recordingMethod": "PASSIVELY_MEASURED",
        "device": { "formFactor": "WATCH", "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "exercise": {
        "interval": {
          "startTime": "2026-01-02T00:00:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-02T00:20:00Z",
          "endUtcOffset": "32400s"
        },
        "exerciseType": "CARDIO_WORKOUT",
        "metricsSummary": {
          "caloriesKcal": 200,
          "averageHeartRateBeatsPerMinute": "100",
          "activeZoneMinutes": "10",
          "heartRateZoneDurations": {
            "lightTime": "300s",
            "moderateTime": "800s",
            "vigorousTime": "100s",
            "peakTime": "0s"
          }
        },
        "exerciseMetadata": {},
        "displayName": "アクティビティ",
        "activeDuration": "1200s",
        "updateTime": "2026-01-02T02:00:00.000000Z",
        "createTime": "2026-01-02T02:00:00.000000Z"
      }
    },
    {
      "name": "users/<USER_ID>/dataTypes/exercise/dataPoints/<DATA_POINT_ID_2>",
      "dataSource": {
        "recordingMethod": "ACTIVELY_MEASURED",
        "device": { "formFactor": "WATCH", "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "exercise": {
        "interval": {
          "startTime": "2026-01-01T10:00:00Z",
          "startUtcOffset": "32400s",
          "endTime": "2026-01-01T11:00:00Z",
          "endUtcOffset": "32400s"
        },
        "exerciseType": "WEIGHTLIFTING",
        "metricsSummary": {
          "caloriesKcal": 400,
          "averageHeartRateBeatsPerMinute": "100",
          "activeZoneMinutes": "20",
          "heartRateZoneDurations": {
            "lightTime": "1800s",
            "moderateTime": "1800s",
            "vigorousTime": "0s",
            "peakTime": "0s"
          }
        },
        "exerciseMetadata": {},
        "displayName": "ウェイトリフティング",
        "activeDuration": "3600s",
        "exerciseEvents": [
          {
            "eventTime": "2026-01-01T10:00:00Z",
            "eventUtcOffset": "32400s",
            "exerciseEventType": "START"
          },
          {
            "eventTime": "2026-01-01T11:00:00Z",
            "eventUtcOffset": "32400s",
            "exerciseEventType": "STOP"
          }
        ],
        "updateTime": "2026-01-01T11:00:03.000000Z",
        "createTime": "2026-01-01T10:06:00.000000Z"
      }
    }
    // 全 26 件中、exerciseType が異なる先頭 2 件に絞った。以下省略 (他は主に MOTORCYCLE)。
  ]
}
```

## datapoints heart-rate (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints heart-rate --from 2026-09-25T10:00:00Z --to 2026-09-25T10:05:00Z` (Pixel Watch 4)。CLI の実出力 (`{"dataPoints": [...]}` の形で `nextPageToken` は含まない)。全 138 件中先頭 2 件。

```jsonc
{
  "dataPoints": [
    {
      "dataSource": {
        "recordingMethod": "PASSIVELY_MEASURED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "heartRate": {
        "sampleTime": {
          "physicalTime": "2026-01-01T10:04:59Z",
          "utcOffset": "32400s",
          "civilTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 19, "minutes": 4, "seconds": 59 }
          }
        },
        "beatsPerMinute": "60"
      }
    },
    {
      "dataSource": {
        "recordingMethod": "PASSIVELY_MEASURED",
        "device": { "displayName": "Pixel Watch 4" },
        "platform": "FITBIT"
      },
      "heartRate": {
        "sampleTime": {
          "physicalTime": "2026-01-01T10:04:57Z",
          "utcOffset": "32400s",
          "civilTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 19, "minutes": 4, "seconds": 57 }
          }
        },
        "beatsPerMinute": "61"
      }
    }
    // 全 138 件中先頭 2 件に絞った。以下省略。
  ]
}
```

## datapoints weight (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints weight --from 2026-09-01T00:00:00Z --to 2026-09-28T00:00:00Z`。全 12 件中先頭 2 件。データ源は Health Planet アプリが Health Connect に書き込んだ体重で、`dataSource.platform` は `HEALTH_CONNECT`。同一の `physicalTime` と値で `name` だけが異なる記録が 2 件ずつ返った (2026-09-27 の取得では重複は無く、同じ期間は 2 件だった)。

```jsonc
{
  "dataPoints": [
    {
      "name": "users/<USER_ID>/dataTypes/weight/dataPoints/<DATA_POINT_ID_1>",
      "dataSource": {
        "recordingMethod": "UNKNOWN",
        "device": {},
        "application": { "packageName": "jp.healthplanet.healthplanetapp" },
        "platform": "HEALTH_CONNECT"
      },
      "weight": {
        "sampleTime": {
          "physicalTime": "2025-12-31T23:30:00Z",
          "utcOffset": "32400s",
          "civilTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 8, "minutes": 30, "seconds": 0 }
          }
        },
        "weightGrams": 60000
      }
    },
    {
      "name": "users/<USER_ID>/dataTypes/weight/dataPoints/<DATA_POINT_ID_2>",
      "dataSource": {
        "recordingMethod": "UNKNOWN",
        "device": {},
        "application": { "packageName": "jp.healthplanet.healthplanetapp" },
        "platform": "HEALTH_CONNECT"
      },
      "weight": {
        "sampleTime": {
          "physicalTime": "2025-12-31T23:30:00Z",
          "utcOffset": "32400s",
          "civilTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 8, "minutes": 30, "seconds": 0 }
          }
        },
        "weightGrams": 60000
      }
    }
    // 全 12 件中先頭 2 件に絞った。以下省略。
  ]
}
```

## datapoints body-fat (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints body-fat --from 2026-09-01T00:00:00Z --to 2026-09-28T00:00:00Z`。全 12 件中先頭 2 件。データ源は `weight` と同じく Health Planet アプリが Health Connect に書き込んだ体脂肪率で、こちらも同一の `physicalTime` と値で `name` だけが異なる記録が 2 件ずつ返った。

```jsonc
{
  "dataPoints": [
    {
      "name": "users/<USER_ID>/dataTypes/body-fat/dataPoints/<DATA_POINT_ID_1>",
      "dataSource": {
        "recordingMethod": "UNKNOWN",
        "device": {},
        "application": { "packageName": "jp.healthplanet.healthplanetapp" },
        "platform": "HEALTH_CONNECT"
      },
      "bodyFat": {
        "sampleTime": {
          "physicalTime": "2025-12-31T23:30:00Z",
          "utcOffset": "32400s",
          "civilTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 8, "minutes": 30, "seconds": 0 }
          }
        },
        "percentage": 20.0
      }
    },
    {
      "name": "users/<USER_ID>/dataTypes/body-fat/dataPoints/<DATA_POINT_ID_2>",
      "dataSource": {
        "recordingMethod": "UNKNOWN",
        "device": {},
        "application": { "packageName": "jp.healthplanet.healthplanetapp" },
        "platform": "HEALTH_CONNECT"
      },
      "bodyFat": {
        "sampleTime": {
          "physicalTime": "2025-12-31T23:30:00Z",
          "utcOffset": "32400s",
          "civilTime": {
            "date": { "year": 2026, "month": 1, "day": 1 },
            "time": { "hours": 8, "minutes": 30, "seconds": 0 }
          }
        },
        "percentage": 20.0
      }
    }
    // 全 12 件中先頭 2 件に絞った。以下省略。
  ]
}
```

## daily-rollup total-calories (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- daily-rollup total-calories --from 2026-09-19 --to 2026-09-25` (Pixel Watch 4)。CLI の実出力 (`{"rollupDataPoints": [...]}` の形で `nextPageToken` は含まない)。全 7 件を掲載した (省略なし)。

```json
{
  "rollupDataPoints": [
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 7 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 8 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2000.1234560000003 }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 6 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 7 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2100.2345670000002 }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 5 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 6 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2200.345678 }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 4 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 5 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2300.456789 }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 3 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 4 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2400.1971 }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 2 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 3 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2500.62642 }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 1 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 2 },
        "time": {}
      },
      "totalCalories": { "kcalSum": 2600.789123 }
    }
  ]
}
```

## daily-rollup steps (実測)

取得コマンド (2026-10-12 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- daily-rollup steps --from 2026-09-19 --to 2026-09-25` (Pixel Watch 4)。CLI の実出力 (`{"rollupDataPoints": [...]}` の形で `nextPageToken` は含まない)。全 7 件中先頭 2 件。

```jsonc
{
  "rollupDataPoints": [
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 7 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 8 },
        "time": {}
      },
      "steps": { "countSum": "9000" }
    },
    {
      "civilStartTime": {
        "date": { "year": 2026, "month": 1, "day": 6 },
        "time": {}
      },
      "civilEndTime": {
        "date": { "year": 2026, "month": 1, "day": 7 },
        "time": {}
      },
      "steps": { "countSum": "6000" }
    }
    // 全 7 件中先頭 2 件に絞った。以下省略。
  ]
}
```

## get (実測)

取得コマンド (2026-10-13 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- get users/<USER_ID>/dataTypes/nutrition-log/dataPoints/<DATA_POINT_ID>` (上記 create で登録した記録)。応答は `Operation` で包まれず、`DataPoint` がそのまま返る (`name` ・ `dataSource` ・ `nutritionLog` のみで `create` の `response` と同じ形)。

```json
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
```

削除後に同じ `name` で `get` を叩くと 404 になる (`responses-write.md` の「batch-delete (実測)」参照)。

## datapoints nutrition-log (実測)

取得コマンド (2026-10-13 JST 取得): `npx --no --prefix "<scripts の絶対パス>" -- datapoints nutrition-log --from 2026-10-13 --to 2026-10-14` (上記 create で登録した記録のみが該当期間に存在した状態)。`{"dataPoints": [...]}` の形で、要素は `get` と同じ `DataPoint`。

```json
{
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
```

filter は `nutrition_log.interval.civil_start_time` (日付) のみ通る。`start_time`・`end_time`・`civil_end_time` はいずれも 400 (`INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER`)。`pageSize=10000` は通った (`pageSize=25` は未検証)。

## データ源の検証記録 (実測)

- データ源は Fitbit・Pixel Watch と、Health Connect 経由の一部データ型。公式ドキュメントでは Health Connect のデータ型は 2026 Q4 に追加予定で未提供とされていた。出典: <https://developers.google.com/health/about>。ただし 2026-09-27 時点の実測では、少なくとも体重 (`weight`) と体脂肪率 (`body-fat`) は取得できた。Health Planet アプリが Health Connect に書き込んだデータで、`dataSource.platform` が `HEALTH_CONNECT` として返る。
- `datapoints --reconcile` は google-wearables (Fitbit・Pixel Watch) 由来のデータだけをマージするため、Health Connect 由来の型 (`weight` ・ `body-fat`) では空になる (2026-09-27 実測)。
- 参考 (2026-09-27 実測、`--reconcile` は family 名を選べない固定フラグのため、その挙動とは別に内部検証したもの): `dataSourceFamily` に `users/me/dataSourceFamilies/health-connect` を直接指定しても family 自体が存在せず 400 (`Data family is missing or is not supported`) になる。

## filter の検証記録 (実測)

- `dataPoints:reconcile` も `dataPoints` (list) と同じ `pageSize` を受ける (2026-09-26 実測: sleep に `pageSize=25`、steps・heart-rate に `pageSize=10000` を付けて HTTP 200、件数も list と整合)。
- `heart-rate` は `pageSize` 未指定で 50 件/ページだった (2026-09-26 実測)。既定値は型によって公式リファレンスの記載 (既定 1440・最大 10000、`exercise` と `sleep` は既定・最大とも 25) と異なりうる。
- weight・body-fat は `--reconcile` を付けると空になる (2026-09-27 実測)。nutrition-log は RFC3339・終了基準の filter がいずれも 400 になる (2026-09-27 実測)。
- 日付の filter は記録時のローカル時刻の暦日で切られる (2026-12-06 実測)。`datapoints sleep --from=2026-11-29 --to=2026-12-06` の応答に、起床時刻が UTC では前日 (JST では 11-29 の朝) の記録が含まれた。公式リファレンスは civil time を "in the timezone the subject is in" と説明している。出典: <https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints>
- 主睡眠でない sleep のレコードは `metadata` に `mainSleep` キーが無かった (2026-12-06 実測、同じ応答の 9 件中 2 件)。`false` の値を持つレコードは無かった。
- filter の組み立ては `lib/filter.ts` の表に集約してある (2026-09-26、Pixel Watch 4 で実測)。
  - steps・active-minutes・distance は `<snake>.interval.start_time` (RFC3339) と `<snake>.interval.civil_start_time` (日付) の両方が通る。active-zone-minutes は未実測で同じ表に乗せてあるだけ。
  - exercise は `exercise.interval.civil_start_time` (日付) のみ通る。nutrition-log も同じで、`nutrition_log.interval.civil_start_time` (日付) のみ通る。nutrition-log の `pageSize` は 10000 が通った (`pageSize=25` は未検証。いずれも 2026-09-27 実測)。
  - sleep は `sleep.interval.end_time` (RFC3339) と `sleep.interval.civil_end_time` (日付) のみ通る。
  - heart-rate・weight・body-fat (Sample 型) は、それぞれ `heart_rate.sample_time.physical_time`・`weight.sample_time.physical_time`・`body_fat.sample_time.physical_time` を使う。いずれも RFC3339 のみ受け付ける。
  - 非対応の組み合わせ (exercise + RFC3339、heart-rate + 日付など) はリクエスト前にエラーになり、メッセージにどちらの形式なら通るかを書く。
- 出力は `nextPageToken` が空になるまで全ページ結合した `{"dataPoints": [...]}`。最終ページは `dataPoints`・`nextPageToken` の両キーが省略された `{}` で返ることがある (2026-09-26 実測、steps 6 ページ目。proto3 の JSON マッピングで空の repeated field がまるごと省略されるため)。この場合はページ終端として扱い、それまでに集めた結果をそのまま返す。

## daily-rollup・rollup の検証記録 (実測)

- `daily-rollup` の dataType は identifier (kebab-case、例 `total-calories`) をそのまま URL パスに使う (2026-09-26 実測)。
- `rollup` は値が 0 の窓を応答に含まない (2026-09-27 実測、steps の 10 分窓)。
- `daily-rollup steps --from=2026-12-05 --to=2026-12-05` の `countSum` は `datapoints steps --from=2026-12-05 --to=2026-12-06` の `count` の合計と一致した (2026-12-06 実測)。1 日窓と日付の filter は同じ暦日で切られている。
