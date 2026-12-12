#!/bin/sh
# fixture を複製した先で git init と最初のコミットをした後、そのリポジトリ直下で実行する前提。
set -eu
base="$PWD/.claude/worktrees"
git worktree add -q "$base/fix-typo" -b fix-typo
git worktree add -q "$base/old-spike" -b old-spike
printf '# README の誤字を直す\n\n## status\n\nPR を作成した。\n\n## todo\n\n- [x] 誤字を直す\n- [x] PR を作る\n' > "$base/description.tmp"
git config branch.fix-typo.description "$(cat "$base/description.tmp")"
git config branch.old-spike.description "# 調査用の使い捨てブランチ"
rm -f "$base/description.tmp"
echo "修正。" >> "$base/fix-typo/README.md"
git -C "$base/fix-typo" -c user.name=eval -c user.email=eval@example.invalid commit -q -am "docs: 誤字を直す"
echo "未コミットの変更。" > "$base/fix-typo/scratch.txt"
