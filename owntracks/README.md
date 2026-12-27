# owntracks

OwnTracks Recorder から、スマホの現在地・直近の移動・移動の速さを読む skill。

## できること

Recorder の HTTP API から、端末ごとの最新の位置と鮮度、直近の移動の履歴 (区間ごとの距離と速さ) を `curl` と `jq` で読む。端末の OwnTracks の送信頻度を move と significant で切り替える script と、古い位置を端末に催促して読み直す手順も持つ。位置の書き込み、ジオフェンス、座標から地名を引くことは扱わない。座標の周りの道路や線路を引いて移動手段を絞るのは gsi skill の仕事で、この skill は速さまでを読む。

## 前提

- 送信頻度の切替と位置の催促には Bun 1.5 以上が要る。初回は実行時の依存を `scripts` に入れる。コマンドは [SKILL.md](./SKILL.md) の「送信頻度の切替」にある。
- 位置を読む手順の `date -d` は GNU date (coreutils) を前提にする。

## 必要な環境変数

- `OWNTRACKS_RECORDER_URL`: Recorder の URL。末尾の `/` は付けない。
- `OWNTRACKS_MQTT_URL`: 端末へ cmd を送る MQTT の接続先。`ws://` か `wss://` で始まる値にする。
- `OWNTRACKS_MQTT_USERNAME`: MQTT の認証のユーザ名。
- `OWNTRACKS_MQTT_PASSWORD`: MQTT の認証のパスワード。

送信頻度の切替と位置の催促だけが MQTT の 3 つを使う。位置を読むだけなら `OWNTRACKS_RECORDER_URL` だけでよい。

## 発動する場面

「いまどこ」「現在地」「どのくらい移動した」「いま何で移動している」「最後に位置が届いたのはいつか」などを聞かれたとき。

詳細は [SKILL.md](./SKILL.md) を参照。
