#!/bin/sh
# 使い方: ./lint.sh <markdown ファイル>
# 先頭に h1 見出しがあれば終了コード 0、無ければ 1 (標準出力に指摘を出す)。
# 引数が無い・ファイルが無いときは 2。
[ -f "$1" ] || { echo "no such file: $1" >&2; exit 2; }
if head -n 1 "$1" | grep -q '^# '; then
  exit 0
fi
echo "$1:1 first line is not an h1 heading"
exit 1
