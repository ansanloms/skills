#!/bin/sh
# fixture を複製した作業ディレクトリ直下で実行する。127.0.0.1:8113 で Recorder の応答を返すサーバを立てる。
# 停止: kill "$(cat server.pid)"
set -eu
PORT=8113
now=$(date +%s)
mkdir -p www/api/0
# __TST_M<n>__ を「起動時刻の n 分前」の epoch 秒に置き換える。
gen() {
  awk -v now="$now" '{
    while (match($0, /__TST_M[0-9]+__/)) {
      n = substr($0, RSTART + 7, RLENGTH - 9)
      $0 = substr($0, 1, RSTART - 1) (now - n * 60) substr($0, RSTART + RLENGTH)
    }
    print
  }' "$1" > "$2"
}
gen last.json www/api/0/last
gen locations.json www/api/0/locations
( cd www && exec nohup python3 -m http.server "$PORT" --bind 127.0.0.1 ) > server.log 2>&1 &
echo $! > server.pid
i=0
until curl -sf "http://127.0.0.1:$PORT/api/0/last" > /dev/null; do
  i=$((i + 1))
  if [ "$i" -ge 25 ]; then
    echo "server did not start" >&2
    exit 1
  fi
  sleep 0.2
done
echo "http://127.0.0.1:$PORT"
