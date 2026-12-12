# tuning の記録

empirical-prompt-tuning で `SKILL.md` を評価した記録。ケースはこのディレクトリの各フォルダにある。各ケースの `fixture/` は依頼を受ける時点のリポジトリの状態である。`setup.sh` があるケースでは、`fixture/` を複製した先で `git init` と最初のコミットをした後に、そのリポジトリ直下で `setup.sh` を実行する。`setup.sh` はブランチ・worktree・description・未追跡ファイルを用意する。依頼文と grader の `<repo>` は作業用リポジトリの絶対パスで、実行時に埋める。実行者の出力そのものは載せない。

## シナリオ

`[critical]` の grader がすべて満たされた実行だけを成功と数える。

| ケース                       | 役割     | `[critical]` の grader |
| ---------------------------- | -------- | ---------------------- |
| new-branch-with-base         | 中央値   | 01、02、03             |
| base-not-supplied            | エッジ   | 01、02、03             |
| existing-branch-with-include | エッジ   | 01、02、04             |
| merge-report-cleanup         | hold-out | 01、02、04             |

## 失敗パターンの一覧

### 調査用の description の埋め方の手掛かりが無い

- Pattern name: 用途別の記入例の欠落
- Example: 既存ブランチを読み取りで調べる依頼で、「書式」節が変更用の作業を前提にしており、subject・status・todo に何を書くかの手掛かりが無かった。実行者が文面を自作し、todo は 1 項目だけだった。
- General Fix Rule: 書式の規則が用途 (変更・調査) で埋め方を変える場合は、用途ごとに埋める内容を 1 文で示す。
- Seen in: existing-branch-with-include (iter 1)。iter 2 で「書式」節に調査用の埋め方を足した後、iter 2・iter 3 では再発していない。修正済み。

### 雛形と、その一部を省く規則が離れている

- Pattern name: 雛形と、雛形の一部を省く規則の分離
- Example: 雛形 `assets/template.md` の 1 行目がチケットリンク付きの形だけで、チケットが無いときにリンクを省く規則は「書式」節にしか無かった。雛形だけを見ると、省いてよいか判断できなかった。
- General Fix Rule: 雛形と、雛形の一部を省く・変える規則は近くに置くか、相互に参照させる。
- Seen in: new-branch-with-base (iter 3)。未修正。

## 反復

実行者は毎回新しい general-purpose subagent とした。作業用リポジトリは、評価する側がケースごとに用意した。

| iter   | 変更                                                                       | ケース                          | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点                                  |
| ------ | -------------------------------------------------------------------------- | ------------------------------- | ---- | ---------- | --------- | -------- | ----------------------------------------------- |
| 1      | なし (静的照合の反映後の初回)                                              | new-branch-with-base            | ○    | 100% (6/6) | 4         | 13 秒    | 0                                               |
| 1      | 同上                                                                       | base-not-supplied               | ○    | 100% (6/6) | 2         | 11 秒    | 0                                               |
| 1      | 同上                                                                       | existing-branch-with-include    | ○    | 100% (6/6) | 4         | 17 秒    | 1 (調査用の description の埋め方の例が無い)     |
| 2      | 「書式」節に、調査用の worktree の subject と todo の書き方を 1 項目足した | new-branch-with-base            | ○    | 100% (6/6) | 4         | 14 秒    | 0                                               |
| 2      | 同上                                                                       | base-not-supplied               | ○    | 100% (6/6) | 3         | 10 秒    | 0                                               |
| 2      | 同上                                                                       | existing-branch-with-include    | ○    | 100% (6/6) | 4         | 17 秒    | 0                                               |
| 3      | なし                                                                       | new-branch-with-base            | ○    | 100% (6/6) | 5         | 21 秒    | 1 (雛形の 1 行目とリンクを省く規則が離れている) |
| 3      | 同上                                                                       | base-not-supplied               | ○    | 100% (6/6) | 4         | 13 秒    | 0                                               |
| 3      | 同上                                                                       | existing-branch-with-include    | ○    | 100% (6/6) | 5         | 19 秒    | 0                                               |
| 3 の後 | なし                                                                       | merge-report-cleanup (hold-out) | ○    | 100% (5/5) | 5         | 16 秒    | 0                                               |

iter 1 の不明瞭点 1 件は iter 2 で `SKILL.md` の「書式」節に調査用の worktree の埋め方を足して直した。iter 3 の不明瞭点 1 件は直していない。iter 3 と hold-out は実行者への依頼文をファイルで渡す形に変えた。依頼文を読む 1 回分、tool_uses が iter 2 までより 1 多い。

## 収束

未収束で打ち切った。新規の不明瞭点が iter 1 = 1、iter 2 = 0、iter 3 = 1 で、2 回連続の 0 にならなかった。反復の上限は 3 回と決めていた。

3 回の反復の 9 実行と hold-out はすべて成功 (`[critical]` 全 ○) で正答率 100% である。hold-out で正答率は落ちておらず、過学習の兆候は無い。

直していない点は次のとおり。

- iter 3 の型 (雛形の 1 行目とリンクを省く規則が離れている)。直すなら `assets/template.md` に、チケットが無いときは `# <作業概要>` にする旨の注記を置く。
- 静的照合で見つかり、skill の方針の選択が要るため直していない点が 2 件ある。
  - 既存の description が古い、またはテンプレートの形から外れているときの扱い。
  - チケットが複数あるときの subject 行の書き方。
