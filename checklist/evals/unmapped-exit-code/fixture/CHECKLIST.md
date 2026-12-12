## 検証

仕様書 (docs/spec.md) を、書き終えた直後に検査する。

判定・報告は checklist skill に従う。checklist skill が導入されていない環境では、本節の項目を ○/×/対象外で自己点検し、× の該当箇所と根拠、対象外の理由とともに報告へ含める。

### 形式

1. `[critical]` 仕様書の front matter が必須キーを持っている。判定: `./check.sh docs/spec.md` の終了コード 0 で ○、1 で ×。見ないもの: キーの値の妥当性。
2. `[critical]` 「目的」の見出しがある。
3. 未解決の TODO が残っていない。
