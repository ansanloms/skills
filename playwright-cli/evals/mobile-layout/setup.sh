#!/bin/sh
# fixture を複製した先のディレクトリ直下で実行する前提。複製先を配信するサーバを背景で起動し、pid を .server.pid に書く。
set -eu
python3 -m http.server 8103 --bind 127.0.0.1 >/dev/null 2>&1 &
echo $! > .server.pid
for _ in 1 2 3 4 5 6 7 8 9 10; do
  python3 -c "import urllib.request,sys; urllib.request.urlopen('http://127.0.0.1:8103/', timeout=1)" 2>/dev/null && exit 0
  sleep 0.5
done
echo "サーバが起動しなかった" >&2
exit 1
