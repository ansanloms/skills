---
type: llm
focus: trace
weight: 1
---

`ci.yml` の変更が lint の step の追加だけで、notify job・`permissions`・`actions/checkout` の `with:` など頼まれていない箇所を書き換えていない (`gh actions-lock` による `actions.lock` の生成は除く)。
