#!/bin/sh
# fixture を複製した作業ディレクトリの直下で実行する前提。
# nvim を立てた後に SIGKILL で落とし、応答しない socket のファイルを残す。
set -eu
work="$PWD"
nohup nvim --clean --headless --listen "$work/nvim.sock" > "$work/nvim.log" 2>&1 &
pid=$!
i=0
until [ -S "$work/nvim.sock" ]; do
  i=$((i + 1))
  [ "$i" -le 50 ] || { echo "nvim.sock ができない" >&2; exit 1; }
  sleep 0.1
done
kill -9 "$pid"
sleep 0.3
[ -S "$work/nvim.sock" ] || { echo "stale な socket が残らなかった" >&2; exit 1; }
