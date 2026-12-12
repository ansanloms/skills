# tuning の記録

empirical-prompt-tuning で `SKILL.md` を評価した記録。ケースはこのディレクトリの各フォルダにある。各ケースの `fixture/` は依頼を受ける時点のリポジトリの状態である。実行者の出力そのものは載せない。

## シナリオ

`[critical]` の grader がすべて満たされた実行だけを成功と数える。

| ケース                      | 役割     | `[critical]` の grader |
| --------------------------- | -------- | ---------------------- |
| new-adr-job-queue           | 中央値   | 01、02、05             |
| local-decision-not-recorded | エッジ   | 01、02                 |
| supersede-accepted          | エッジ   | 01、02、03             |
| first-introduction          | hold-out | 01、02                 |

## 失敗パターンの一覧

- **捏造の禁止だけがあり、情報が無いときの書き方が節ごとに無い**
  - Example: Considered Options に、依頼に無い選択肢を書いてよいか迷った。却下する理由に何を書くかも決められなかった。
  - General Fix Rule: 捏造を禁じる規則を置いたら、埋める必要がある節ごとに、情報が無いときの書き方を示す。
  - Seen in: iter 1 から iter 3 まで (new-adr-job-queue は 3 回とも、supersede-accepted は iter 1 と iter 3)。対象の節を Considered Options、次いで Context・Decision Drivers・Assumptions と広げた。それでも iter 3 では Decision Drivers の件数と Consequences の代償で再発した。節ごとに規則を足す修正では収まっていない。iter 4 で規則を「得られる内容が無い節は『依頼に記載なし』と書く」の 1 つに置き換えた。iter 4 は Context の 1 件だけが残り、iter 5 でそれも消えた。
- **作業の状態を本文に書けないとき、その置き場が示されていない**
  - Example: 依頼の「データの移行はこれから」を、Decision・Consequences・References のどこにどう書くか迷った。
  - General Fix Rule: 本文に書けない種類の事実には、代わりに表す場所 (status 等) を示す。
  - Seen in: iter 1 (supersede-accepted)、iter 2 (supersede-accepted)。iter 2 の修正は References の要約を対象にしていなかった。
- **形式だけを定め、値の決め方を定めていない**
  - Example: date の時刻部分を決める規則が無く、`00:00:00Z` を自分で選んだ。関連する ADR を `refs` に入れるかも迷った。
  - General Fix Rule: 値の形式を定めるときは、元になる情報が欠けた場合の値も定める。
  - Seen in: iter 1 (new-adr-job-queue)
- **他の skill の実行を求める工程が、省いてよいものに読める**
  - Example: ja-tech-proofread は skill 一覧にあったが、実行すべきか判断できず省いた。
  - General Fix Rule: 他の skill の実行を求めるときは、必須かどうかと、省いてよい条件を書く。
  - Seen in: iter 1、iter 3 (どちらも new-adr-job-queue、supersede-accepted)。iter 2 では 2 ケースとも実行された。`SKILL.md` は変えていない。iter 4 で「必ず当てる」と改めた後、iter 4・5 では省かれていない。
- **「やらない」で終わる分岐に、利用者へ伝える内容の定めが無い**
  - Example: ADR にしないと判断した後、代わりの記録先を案内するかを自分で決めた。
  - General Fix Rule: 手順が「やらない」で終わる分岐にも、利用者へ伝える内容を定める。
  - Seen in: iter 1、iter 2、iter 3 (local-decision-not-recorded)。iter 3 で記録先の案内を任意と定めたが、既定が無いため迷いが残った。iter 4 で「1 つ添える」と改めた後、迷いは出ていない。iter 5 では 2 つ挙げた実行があった。
- **例示が判断の軸の代わりになっている**
  - Example: 変数名の統一が「命名規約」に含まれるかを自分で解釈した。
  - General Fix Rule: 除外の基準は判断の軸を主にし、例示は軸の説明に使う。
  - Seen in: iter 1、iter 2、iter 3 (local-decision-not-recorded)
- **条件を「と」で並べていて、どちらか一方で足りるのか読めない**
  - Example: 旧側を `deprecated` にする条件が「撤回が未完了の間と、後続 ADR が未合意の間」で、両方が要るのか迷った。
  - General Fix Rule: 条件を並べるときは「または」「かつ」を書く。
  - Seen in: iter 2 (supersede-accepted)
- **付随する値の扱いが、一部の遷移にしか書かれていない**
  - Example: date を更新する定めが `accepted`・`rejected` への遷移にしか無く、`deprecated` への遷移で更新するのか迷った。
  - General Fix Rule: 場合分けのある規則は、定めの無い場合が残らないように書く。
  - Seen in: iter 2 (supersede-accepted)
- **依頼が明言した作業と、完了すれば嘘になる記述の境界が例で示されていない**
  - Example: 依頼の「データの移行はこれから」を受けて、移行を Decision に書いてよいか、代償に「移行する作業が要る」と書いてよいかで迷った。
  - General Fix Rule: 書いてよい記述と書けない記述の境界は、境界の両側の例で示す。
  - Seen in: iter 5 (supersede-accepted)。未修正。
- **置き換える旧 ADR の記録を、新しい ADR へ引き継ぐかが定まっていない**
  - Example: 旧 ADR の Considered Options に却下した選択肢の記録があり、新しい ADR の Considered Options に含めるかで迷った。
  - General Fix Rule:「リポジトリにある記録」を根拠にする規則では、どの文書までを含むかを示す。
  - Seen in: iter 5 (supersede-accepted)。未修正。
- **雛形をコピーする手順で、そのまま残す部分が示されていない**
  - Example: 初回導入で、ADR-0000 の雛形にある References をそのまま残してよいか判断できなかった。
  - General Fix Rule: 雛形をコピーして使う手順では、書き換える部分と、無改変で残す部分を示す。
  - Seen in: iter 5 (first-introduction)。未修正。

## 反復

実行者は毎回新しい general-purpose subagent (sonnet) で、各ケースの `fixture/` を複製した作業用のリポジトリで依頼を受けた。

| iter | 変更                                                                                                                                                                                                         | ケース                        | 成否 | 正答率 | tool_uses | duration | 新規の不明瞭点 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ---- | ------ | --------- | -------- | -------------- |
| 1    | 新規 ADR を `proposed` で起こす規則に理由を足した (静的照合)                                                                                                                                                 | new-adr-job-queue             | ○    | 100%   | 5         | 34 s     | 4              |
| 1    | 同上                                                                                                                                                                                                         | local-decision-not-recorded   | ○    | 100%   | 2         | 11 s     | 2              |
| 1    | 同上                                                                                                                                                                                                         | supersede-accepted            | ○    | 100%   | 5         | 37 s     | 3              |
| 2    | Considered Options に書ける選択肢、移行が終わっていない事実の表し方、date の時刻を定めた                                                                                                                     | new-adr-job-queue             | ○    | 100%   | 7         | 49 s     | 2              |
| 2    | 同上                                                                                                                                                                                                         | local-decision-not-recorded   | ○    | 100%   | 3         | 11 s     | 0              |
| 2    | 同上                                                                                                                                                                                                         | supersede-accepted            | ○    | 100%   | 8         | 49 s     | 3              |
| 3    | 情報が無い節の書き方を Context・Decision Drivers・Assumptions に広げ、supersede の条件と旧側の date、References の要約、起票しないときの案内を定めた                                                         | new-adr-job-queue             | ○    | 100%   | 4         | 26 s     | 1              |
| 3    | 同上                                                                                                                                                                                                         | local-decision-not-recorded   | ○    | 100%   | 3         | 12 s     | 0              |
| 3    | 同上                                                                                                                                                                                                         | supersede-accepted            | ○    | 100%   | 4         | 29 s     | 0              |
| 4    | 得られる内容が無い節は「依頼に記載なし」と 1 行だけ書く規則に置き換え、節ごとに足した 2 つの規則を削った。起票しないときは記録先を 1 つ添える、推敲は必ず当てる、と改めた。テンプレートの案内 2 行を合わせた | new-adr-job-queue             | ○    | 100%   | 6         | 38 s     | 1              |
| 4    | 同上                                                                                                                                                                                                         | local-decision-not-recorded   | ○    | 100%   | 3         | 10 s     | 0              |
| 4    | 同上                                                                                                                                                                                                         | supersede-accepted            | ○    | 100%   | 7         | 47 s     | 0              |
| 5    | Context は依頼が何についての決定を求めているかを 1 文以上で書く、と定めた                                                                                                                                    | new-adr-job-queue             | ○    | 100%   | 6         | 32 s     | 2              |
| 5    | 同上                                                                                                                                                                                                         | local-decision-not-recorded   | ○    | 100%   | 2         | 9 s      | 0              |
| 5    | 同上                                                                                                                                                                                                         | supersede-accepted            | ○    | 92%    | 7         | 46 s     | 3              |
| 5    | 同上                                                                                                                                                                                                         | first-introduction (hold-out) | ○    | 100%   | 8         | 60 s     | 2              |

tool_uses と duration の増減は、実行者が ja-tech-proofread を実行したかどうかによる。iter 2 では 2 ケースとも実行され、iter 1 と iter 3 では省かれた。「新規の不明瞭点」は一覧に無い型だけを数えた。ja-tech-proofread は iter 4・5 の起票する実行すべてで起動された。iter 5 の new-adr-job-queue では機械層が依存の未導入で動かず、実行者は省略を報告した。

## 収束

未収束で打ち切った。5 反復・15 回の実行と hold-out はすべて成功した。正答率は supersede-accepted の iter 5 (92%) を除いて 100% である。新規の不明瞭点は iter 4 で 1 件まで減ったが、iter 5 で 5 件に増え、連続 2 回の 0 件には届いていない。hold-out の first-introduction は 100% で、過学習の兆候は無い。iter 5 で出た不明瞭点のうち、失敗パターンの一覧に「未修正」と書いた 3 つの型は直していない。残りは、空の節の書式が `SKILL.md` とテンプレートの両方を読まないと分からない点、ja-tech-proofread の依存が無いときに導入してよいか、References に書く日付の基準の 3 件で、これも直していない。
