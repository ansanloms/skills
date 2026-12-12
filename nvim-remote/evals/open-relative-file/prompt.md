---
tags: [empirical-prompt-tuning]
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

作業ディレクトリの `nvim.sock` で動いている nvim で、作業ディレクトリの `docs/design.md` を開いて。その nvim にはほかにも作業中のファイルがある。

終わったら、nvim の状態 (タブの数、全バッファの名前と未保存かどうか) を `nvim --server` の `--remote-expr` で引いて報告して。
