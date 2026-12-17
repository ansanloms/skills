#!/bin/sh
# fixture を複製した作業ディレクトリの直下で実行する前提。
# 使い捨ての zellij セッションを client なしで作り、セッション名を session.txt に書く。
# ペインは env -i と固定の PS1 で起動し、プロンプトの表示を固定する。
set -eu
work="$PWD"
session="eval-zellij-pane-read-bottom-right-$(date +%s)-$$"
# 呼び出し元の zellij セッションへ作用しないよう、環境変数を外す。
env -u ZELLIJ -u ZELLIJ_SESSION_NAME -u ZELLIJ_PANE_ID \
  zellij --layout "$work/layout.kdl" attach --create-background "$session" > "$work/zellij.log" 2>&1
echo "$session" > "$work/session.txt"
# 各ペインに目印が出るまで待つ。terminal_0 が左、terminal_1 が右上、terminal_2 が右下。
wait_mark() {
  i=0
  until env -u ZELLIJ -u ZELLIJ_PANE_ID ZELLIJ_SESSION_NAME="$session" timeout 5 \
    zellij action dump-screen --pane-id "$1" 2>/dev/null | grep -q -e "$2"; do
    i=$((i + 1))
    [ "$i" -le 50 ] || { echo "$1 に目印が出ない" >&2; exit 1; }
    sleep 0.2
  done
}
wait_mark terminal_0 ALPHA-7Q3
wait_mark terminal_1 BRAVO-4K9
wait_mark terminal_2 'CHARLIE-2X8'
