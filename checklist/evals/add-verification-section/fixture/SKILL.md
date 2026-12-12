---
name: release-notes
description: >-
  リリースの version を渡されたとき、コミット履歴 (changelog.txt) から docs/releases/<version>.md のリリースノートを生成する。
---

# リリースノート生成

## 手順

1. `changelog.txt` から対象 version の行を取り出す。
2. 利用者に見える変更を「変更点」に、互換性を壊す変更を「破壊的変更」に、未解決の不具合を「既知の問題」に分ける。
3. 破壊的変更には移行手順を 1 つ以上添える。
4. `docs/releases/<version>.md` に、見出しを「変更点」「破壊的変更」「既知の問題」の順にして書く。version は `vX.Y.Z` の形にする。
