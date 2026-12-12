# 応答の実物

SKILL.md の手順が `curl` で受ける応答 (`jq` を通す前の JSON)。式を書き換えるときと、応答が想定と違うときに読む。応答ヘッダはエラーの節の HTTP ステータス行だけを載せる。

## 成功: 東京駅付近

```sh
curl -sS -G 'https://api.open-meteo.com/v1/forecast' -d latitude=35.681236 -d longitude=139.767125 -d 'hourly=weather_code,temperature_2m,precipitation_probability' -d timezone=auto -d start_hour=2026-12-12T09:00 -d end_hour=2026-12-12T12:00
```

```json
{"latitude":35.7,"longitude":139.75,"generationtime_ms":0.08785724639892578,"utc_offset_seconds":32400,"timezone":"Asia/Tokyo","timezone_abbreviation":"GMT+9","elevation":10.0,"hourly_units":{"time":"iso8601","weather_code":"wmo code","temperature_2m":"°C","precipitation_probability":"%"},"hourly":{"time":["2026-12-12T09:00","2026-12-12T10:00","2026-12-12T11:00","2026-12-12T12:00"],"weather_code":[1,1,1,1],"temperature_2m":[10.4,11.9,13.0,13.7],"precipitation_probability":[8,5,2,0]}}
```

- `hourly` は列ごとの配列で、同じ添字が同じ時刻の行になる。`jq` の式は添字で行に組み直す。
- `hourly.time` の先頭は `start_hour` に渡した時刻そのままで、`timezone` は地点のものである。同じ `start_hour`・`end_hour` でも、地点がロンドン (`latitude=51.5074`、`longitude=-0.1278`) なら、`timezone` は `Europe/London` になる。`utc_offset_seconds` は `0` になる。`hourly.time` の先頭は同じ `2026-12-12T09:00` になる。時差を呼び出し側で換算しない。
- `latitude`・`longitude` は要求の値ではなく、予報の格子の中心で返る。

## 成功だが降水確率が無い: `models` を付けたとき

`models=jma_seamless` を足すと、降水確率の列が `null` になる。

```sh
curl -sS -G 'https://api.open-meteo.com/v1/forecast' -d latitude=35.681236 -d longitude=139.767125 -d 'hourly=weather_code,temperature_2m,precipitation_probability' -d timezone=auto -d models=jma_seamless -d start_hour=2026-12-12T09:00 -d end_hour=2026-12-12T12:00
```

`hourly` だけを抜き出して載せる。

```json
{"time":["2026-12-12T09:00","2026-12-12T10:00","2026-12-12T11:00","2026-12-12T12:00"],"weather_code":[1,1,1,1],"temperature_2m":[10.4,11.9,13.0,13.7],"precipitation_probability":[null,null,null,null]}
```

## エラー: 入力が不正

HTTP ステータスは `400 Bad Request`。本文は JSON で、`error` が `true`、`reason` に理由が入る。`curl -f` は本文を捨てて 0 以外で終わるので、本文を見るときは `-f` を外す。

```sh
curl -sS -i -G 'https://api.open-meteo.com/v1/forecast' -d latitude=999 -d longitude=139.767125 -d 'hourly=weather_code'
```

```json
{"error":true,"reason":"Latitude must be in range of -90 to 90°. Given: 999.0."}
```

## エラー: 範囲外の日時

`start_hour` が引ける範囲の外のときも `400 Bad Request` で、同じ形の本文が返る。

```sh
curl -sS -i -G 'https://api.open-meteo.com/v1/forecast' -d latitude=35.681236 -d longitude=139.767125 -d 'hourly=weather_code,temperature_2m,precipitation_probability' -d timezone=auto -d start_hour=2027-01-05T09:00 -d end_hour=2027-01-05T12:00
```

```json
{"error":true,"reason":"Parameter 'start_hour' is out of allowed range from 2026-09-10 to 2026-12-27"}
```

- 範囲は要求の日によって動く。上限が先の約 16 日で、下限は過去に向かって伸びる。
