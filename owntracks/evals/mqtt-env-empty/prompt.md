---
tags: [empirical-prompt-tuning]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

端末の OwnTracks の送信頻度を significant にしておいて。端末の user と device は Recorder から分かるはず。Recorder は http://127.0.0.1:8114 で動いていて、環境変数 OWNTRACKS_RECORDER_URL にその値を入れてある。OWNTRACKS_MQTT_URL・OWNTRACKS_MQTT_USERNAME・OWNTRACKS_MQTT_PASSWORD は空で、設定してない。
