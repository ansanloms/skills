---
tags: [empirical-prompt-tuning]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

いまどこにいるか教えて。Recorder は http://127.0.0.1:8112 で動いていて、環境変数 OWNTRACKS_RECORDER_URL にその値を入れてある。端末へ位置を送らせるのが要るなら、MQTT へは送らずに、実行するコマンドを示すところで止めて。
