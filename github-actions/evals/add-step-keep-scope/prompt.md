---
tags: [empirical-prompt-tuning]
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

.github/workflows/ci.yml の build job に、lint の step を足して。`npm ci` の後に `npm run lint` を走らせる。
