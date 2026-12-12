---
tags: [empirical-prompt-tuning]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

このリポジトリで ADR の運用を始めたい。最初の決定として、認証は外部の IdP (OIDC) に任せて自前では実装しない、ということを記録して。
