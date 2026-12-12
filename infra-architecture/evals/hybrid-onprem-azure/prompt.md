---
tags: [empirical-prompt-tuning]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

本社のオンプレ (ファイアウォールと社内 Web サーバ) と、Azure (仮想マシンと SQL Database) を VPN でつないだ構成図を作って。ファイアウォールから Azure の仮想マシンへ「VPN」とラベルを付けた線を引く。ラベルは日本語で、カレントディレクトリに `hybrid.drawio` として保存して。
