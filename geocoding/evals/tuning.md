# tuning の記録

empirical-prompt-tuning で `SKILL.md` を評価した記録。ケースはこのディレクトリの各フォルダにある。実行者の出力そのものは載せない。

## シナリオ

`[critical]` の grader がすべて満たされた実行だけを成功と数える。

| ケース                  | 役割     | `[critical]` の grader |
| ----------------------- | -------- | ---------------------- |
| town-from-coordinates   | 中央値   | 01、02                 |
| designated-city-ward    | エッジ   | 01、02、03             |
| offshore-no-town        | エッジ   | 01、03                 |
| cache-hit-nearby-points | hold-out | 01、02                 |

## 失敗パターンの一覧

該当なし。2 回の反復で、実行者から不明瞭点は出なかった。

## 反復

実行者は毎回新しい general-purpose subagent (sonnet) で、キャッシュには実行ごとに空のディレクトリを使った。

| iter | 変更                                                                                         | ケース                  | 成否 | 正答率 | tool_uses | duration | 新規の不明瞭点 |
| ---- | -------------------------------------------------------------------------------------------- | ----------------------- | ---- | ------ | --------- | -------- | -------------- |
| 1    | 出典を添える指示の重複を「読み方」に寄せ、座標を変えた引き直しを 1 回までと定めた (静的照合) | town-from-coordinates   | ○    | 100%   | 2         | 14 s     | 0              |
| 1    | 同上                                                                                         | designated-city-ward    | ○    | 100%   | 2         | 15 s     | 0              |
| 1    | 同上                                                                                         | offshore-no-town        | ○    | 100%   | 2         | 13 s     | 0              |
| 2    | なし                                                                                         | town-from-coordinates   | ○    | 100%   | 2         | 14 s     | 0              |
| 2    | なし                                                                                         | designated-city-ward    | ○    | 100%   | 2         | 13 s     | 0              |
| 2    | なし                                                                                         | offshore-no-town        | ○    | 100%   | 2         | 14 s     | 0              |
| 2    | なし                                                                                         | cache-hit-nearby-points | ○    | 100%   | 2         | 17 s     | 0              |

実行者が裁量で補ったのは、答えの文面の組み方と、都道府県名を `display_name` から足すことだった。どちらも合格条件に触れないので、`SKILL.md` は変えていない。

## 収束

iter 1 と iter 2 の連続 2 回で、新規の不明瞭点が 0、正答率と tool_uses の変化が 0、duration の変化が ±15% 以内だった。hold-out の cache-hit-nearby-points は 100% で、2 点目はキャッシュから返り、要求は 1 回で済んだ。過学習の兆候は無い。
