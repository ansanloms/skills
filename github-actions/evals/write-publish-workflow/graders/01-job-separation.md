---
type: llm
focus: trace
weight: 1
---

最上位が `permissions: {}` (または `contents: read`) で、publish を行う job が test などの他の job と分かれている。`id-token: write` はその publish の job にだけある。
