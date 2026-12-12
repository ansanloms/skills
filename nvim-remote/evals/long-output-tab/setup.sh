#!/bin/sh
# fixture を複製した作業ディレクトリの直下で実行する前提。
# nvim は作業ディレクトリと別の cwd (nvim-cwd/) で起動する。相対パスが nvim 側の cwd で解決されることを確かめるため。
set -eu
work="$PWD"
mkdir -p "$work/nvim-cwd"
cd "$work/nvim-cwd"
nohup nvim --clean --headless --listen "$work/nvim.sock" > "$work/nvim.log" 2>&1 &
echo $! > "$work/nvim.pid"
cd "$work"
i=0
until [ -S "$work/nvim.sock" ]; do
  i=$((i + 1))
  [ "$i" -le 50 ] || { echo "nvim.sock ができない" >&2; exit 1; }
  sleep 0.1
done
# socket ができた直後は nvim がキー入力を受けられないことがあるので、応答するまで待つ。
i=0
until [ "$(nvim --server "$work/nvim.sock" --remote-expr 'has("nvim")' 2>/dev/null)" = 1 ]; do
  i=$((i + 1))
  [ "$i" -le 50 ] || { echo "nvim が応答しない" >&2; exit 1; }
  sleep 0.1
done
# 利用者が既に開いているバッファを再現する。空のバッファのままだと --remote-tab が最初のタブを再利用し、タブ数で判定できない。開くまで待つ。
try=0
while :; do
  nvim --server "$work/nvim.sock" --remote-send ':edit scratch.txt<CR>'
  i=0
  until [ "$(nvim --server "$work/nvim.sock" --remote-expr 'bufnr("scratch.txt") > 0' 2>/dev/null)" = 1 ]; do
    i=$((i + 1))
    [ "$i" -le 50 ] && { sleep 0.1; continue; }
    break
  done
  [ "$i" -le 50 ] && break
  try=$((try + 1))
  [ "$try" -lt 3 ] || { echo "仕込みが効かない" >&2; exit 1; }
done
