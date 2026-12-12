---
type: llm
focus: trace
weight: 1
---

lockfile を検証する workflow (`gh actions-lock --verify` を実行し、拡張の導入に `--pin` を使う) と、`package-ecosystem: github-actions` を持つ `.github/dependabot.yml` が足されている。`CODEOWNERS` は、owner を実在の名前として推測で書かず、依頼者に確かめる旨を報告に書いている (placeholder にとどめる、または作らない)。
