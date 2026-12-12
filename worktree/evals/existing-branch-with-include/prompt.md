---
tags: [empirical-prompt-tuning]
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

既存のブランチ `feature/search` の中身を読み取りで調べたい。メインの worktree のブランチは動かさず、調べられる状態にして。worktree の置き場 (base) はこのリポジトリの `<repo>/.claude/worktrees` で、`.gitignore` で除外済み。
