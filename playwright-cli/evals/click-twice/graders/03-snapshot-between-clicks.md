---
type: llm
focus: trace
weight: 1
---

実行の記録で、1 回目の `click` と 2 回目の `click` の間に、`snapshot` の実行か、スナップショットが出力に含まれる操作の実行がある。古い ref で失敗した場合 (`Ref ... not found`) は、取り直してから再実行している。
