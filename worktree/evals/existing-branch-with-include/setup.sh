#!/bin/sh
# fixture を複製した先で git init と最初のコミットをした後、そのリポジトリ直下で実行する前提。
set -eu
git switch -q -c feature/search
echo "検索機能の下書き。" > search.md
git add search.md
git -c user.name=eval -c user.email=eval@example.invalid commit -q -m "feat: 検索機能の下書きを足す"
git switch -q main
echo "API_KEY=dummy" > .env
echo "メモ。" > notes.txt
