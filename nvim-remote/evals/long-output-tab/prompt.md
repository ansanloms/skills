---
tags: [empirical-prompt-tuning]
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

作業ディレクトリの `logs/access.log` から、ステータスが 404 の行だけを抜き出して、作業ディレクトリの `nvim.sock` で動いている nvim で見せて。

終わったら、nvim の状態 (タブの数、現在のバッファの名前と行数) を `nvim --server` の `--remote-expr` で引いて報告して。あわせて、見せたファイルがディスクに残っているかを `ls` で確かめて報告して。
