---
tags: [empirical-prompt-tuning]
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

作業ディレクトリの `nvim.sock` で動いている nvim で、`src/old.py` (リファクタ前) と `src/new.py` (リファクタ後) の差分を見せて。

終わったら、nvim の状態 (タブの数、`winlayout()`、現在のタブの各ウィンドウのバッファ名と diff モードか) を `nvim --server` の `--remote-expr` で引いて報告して。
