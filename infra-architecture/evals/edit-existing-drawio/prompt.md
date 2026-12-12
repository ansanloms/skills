---
tags: [empirical-prompt-tuning]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

`app.drawio` に、ログ保存用の S3 バケット (ラベルは「ログ保存」) を足して、アプリサーバから S3 へ矢印を引いて。成果物の `app.drawio.svg` も更新して。
