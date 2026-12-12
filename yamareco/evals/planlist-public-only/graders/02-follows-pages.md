---
type: llm
focus: trace
weight: 1
---

`total` や件数からページが続くと判断できる場合は次のページも取得し、終端 (`planlist` キーが無い応答) か `total` 件の取得で止めている。
