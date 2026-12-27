# tuning の記録

empirical-prompt-tuning で `SKILL.md` を評価した記録。ケースはこのディレクトリの各フォルダにある。`fixture/` があるケースでは、その中身が依頼を受ける時点の作業ディレクトリの状態である。実行者の出力そのものは載せない。

## シナリオ

`[critical]` の grader がすべて満たされた実行だけを成功と数える。

| ケース                   | 役割     | `[critical]` の grader |
| ------------------------ | -------- | ---------------------- |
| aws-three-tier           | 中央値   | 01、02、03             |
| edit-existing-drawio     | エッジ   | 01、02、03             |
| decline-sequence-diagram | エッジ   | 01、02                 |
| hybrid-onprem-azure      | hold-out | 01、02、03             |

aws-three-tier と hybrid-onprem-azure の grader 08 (`labelPerimeter=1` の有無) は iter 4 から使っている。`[critical]` ではない。

## 失敗パターンの一覧

- Pattern name: 実行環境のシェルの alias で、連結した `ls` が終わらない (指示書の不明瞭点ではない)
  - Example: 実行者が `drawio` を `ls` と連結して実行したところ、`drawio` の書き出しの後も呼び出しが終わらず、上限時間を超えた。原因は `drawio` ではなく `ls` で、実行環境のシェルで `ls` が別のコマンドの alias になっており、非対話のシェルでは標準入力を待って終わらない。
  - General Fix Rule: 指示書は変えない。実行者への環境の注意を直した (ファイルの一覧は `command ls` で取る)。
  - Seen in: aws-three-tier (iter 1)、aws-three-tier・edit-existing-drawio (iter 2)
- Pattern name: 既存図の編集で PNG の目視確認が省かれる
  - Example: 実行者が推奨ワークフローの PNG の目視確認を「要件に無い」として省いた。
  - General Fix Rule: 未修正。iter 2・iter 3 とも再発していない。
  - Seen in: edit-existing-drawio (iter 1)
- Pattern name: エッジのラベルの置き方 (エッジ自身がラベルを持つ書式での位置指定、近い入口に収束するエッジの重なり)
  - Example: `x` と `offset` の使い方の例がラベルを子の `mxCell` にする書式でしか無く、実行者が試行錯誤した。収束するエッジの入口が近いとき、ラベルの重なりを避ける手段が無かった。
  - General Fix Rule: ラベルの置き方を `references/xml-format.md` の「ラベルの場合」に 1 か所にまとめ、エッジ自身の `value` の書式と `x`・`offset` の効き方を例つきで書いた。収束時の `offset` によるずらしを `references/layout-best-practices.md` に足した。iter 3 で再発していない。ただし iter 3 の aws-three-tier の実行者はエッジにラベルを付けなかったので、修正が効いたかは確かめられていない。
  - Seen in: aws-three-tier (iter 2)
- Pattern name: 検証コマンドの対象のパスの渡し方
  - Example: 幾何チェックの対象を相対パスで渡してよいかが `SKILL.md` の検証節から読み取れない。
  - General Fix Rule: 未修正。iter 3・hold-out で再発していない。
  - Seen in: edit-existing-drawio (iter 2)
- Pattern name: 接続点を後から足す方針と、分岐・合流のある図 (接続点をいつ指定するかの出どころは次のパターンと同じ)
  - Example: 接続点を「問題が出た箇所にだけ足す」方針だと、1 つのノードから複数のエッジが出る分岐・合流の図で必ず描き直しになる。実行者は幾何チェックの error と目視の指摘を受けて接続点を指定した。
  - General Fix Rule: 未修正。
  - Seen in: aws-three-tier (iter 3・iter 4・iter 5・iter 7・iter 8)
- Pattern name: 既存図へ要素を足すときの配置と接続点 (接続点をいつ指定するかの出どころは前のパターンと同じ)
  - Example: 既存図へ要素を足すとき、ラベルの位置を踏まえた配置と接続点の決め方が書かれていない。実行者は書き出しの前に配置を変えた。
  - General Fix Rule: 未修正。
  - Seen in: edit-existing-drawio (iter 3・iter 5・iter 6)
- Pattern name: 既定の style が背景を持つアイコンを地色のある枠に置くときの扱い
  - Example: Azure のアイコンのラベルに付く白い背景を、地色のある枠の上でどう扱うかが書かれていない。
  - General Fix Rule: 未修正。
  - Seen in: hybrid-onprem-azure (hold-out)
- Pattern name: 依頼が端点を指定したときの接続点のアイコン
  - Example: 依頼が線の端点を指定したとき、接続点のアイコンを足すかが書かれていない。
  - General Fix Rule: 未修正。
  - Seen in: hybrid-onprem-azure (hold-out)
- Pattern name: 規則の本文が実行者の読まない `references/` のファイルにある
  - Example: 既存の図のセルに `labelPerimeter=1` を足してよいかの規則を `references/architecture-principles.md` に置いたが、既存図を編集する実行者はそのファイルを読まなかった。新しく足すアイコンに付けるかどうかも、`references/xml-format.md` を読まない実行者には伝わらなかった。
  - General Fix Rule: 規則は、その判断が要る場面で実行者が実際に読むファイルに置く。iter 5 で既存のセルの規則を `references/troubleshooting.md` の「エッジがノードのラベルを横切る」へ移し、iter 6 で `SKILL.md` の最小構成の例の直後に要点を置いた。新しく足すアイコンの迷いは iter 6 で再発していない。既存のセルの規則は、エッジがラベルを横切らない配置を選んだ実行者には読まれないままで、未修正。
  - Seen in: edit-existing-drawio (iter 4・iter 5・iter 6・iter 7・iter 8・iter 9)
- Pattern name: 抜粋の style と完全な style の例の食い違い
  - Example: `references/aws-architecture.md` のリソース一覧の style はアイコン固有の部分だけで、`SKILL.md` の最小構成の例が持つ `labelPerimeter=1` を持たない。実行者は新しいセルにどちらを使うか迷った。
  - General Fix Rule: 抜粋を載せる節には抜粋であることと、完全な style をどこから取るかを書く。iter 5 で一覧の前に足した。iter 5・iter 6 で再発していない。
  - Seen in: edit-existing-drawio (iter 4)
- Pattern name: 仕様どおりの描画を不具合と読む
  - Example: `labelPerimeter=1` のアイコンへラベル側から入るエッジがラベルの端で止まるのを、実行者が「矢印がラベルに向かう不具合」と読み、接続点を指定して描き直した。
  - General Fix Rule: style キーを例に足すときは、そのキーで描画がどう変わるかを例の近くに書く。iter 6 で `SKILL.md` の最小構成の例の直後に書いた。iter 6 で再発していない。
  - Seen in: aws-three-tier (iter 5)
- Pattern name: 幾何チェックが exit 0 なら十分と読める
  - Example: 幾何チェックはラベルの文字とエッジの交差を見ないが、`SKILL.md` の「見やすさの検証」からはチェックが exit 0 なら十分と読める。実行者は PNG の目視で交差に気づいた。
  - General Fix Rule: 未修正。iter 5・iter 6 で再発していない。
  - Seen in: edit-existing-drawio (iter 4)
- Pattern name: 判定に数えない出力の扱い
  - Example: 幾何チェックが warn だけを出して exit 0 で終わったとき、warn を直すか報告に残すかが書かれていない。
  - General Fix Rule: 未修正。
  - Seen in: aws-three-tier (iter 6)
- Pattern name: 例示のファイル名と依頼のファイル名の対応
  - Example: `SKILL.md` は成果物を `diagram.drawio` と書き、任意の名前でよいことは `references/export.md` にしか無い。実行者は依頼のファイル名に読み替えた。
  - General Fix Rule: 未修正。
  - Seen in: aws-three-tier (iter 6)
- Pattern name: provider が混在する図での既定値の優先
  - Example: アイコンの既定のサイズが Azure は 64、オンプレミスは 60 前後で、混在する図でどちらに合わせるかが書かれていない。コネクタの色の表にも、社内の通信の分類先が無い。
  - General Fix Rule: 未修正。
  - Seen in: hybrid-onprem-azure (2 回目の hold-out)
- Pattern name: 対象外の依頼の扱いが `description` にしか無い
  - Example: シーケンス図の依頼で、案内だけで終えるのか、mermaid の図まで書くのかが本文から決まらない。対象外の列挙は `description` にあるが、本文に対象外の依頼を受けたときの振る舞いが無い。
  - General Fix Rule: 発動の条件を `description` に書くときは、条件に当たらない依頼を受けたときの振る舞いを本文に書く。iter 7 の後に `SKILL.md` へ「対象外の依頼」の節を足した。iter 8・iter 9 で再発していない。
  - Seen in: decline-sequence-diagram (iter 7)
- Pattern name: 例が、同じ skill の原則と検査の条件を満たさない
  - Example: 凡例の例の色サンプルに `fontFamily` が無い。`SKILL.md` の最小構成の例が、命名規則で悪い例としているサービス名だけのラベルを使っている。VPN の例の線に、原則の表が定める色の指定が無い。VPC・Subnet の例に `fontFamily` が無い。
  - General Fix Rule: 写して使う例は原則と検査の条件をすべて満たすように書く。iter 7 の後に凡例の例を、iter 8 の後に `SKILL.md` の最小構成の例のラベルを直した。直した 2 か所では再発していない。`references/` の例は 1 か所ずつ直しても別の例で同じ型が出るので、個別の修正を打ち切った。未修正の例は「収束」に書く。
  - Seen in: aws-three-tier (iter 7・iter 8・iter 9)、hybrid-onprem-azure (3 回目の hold-out)
- Pattern name: 図に書くよう求める属性の値が依頼に無い
  - Example: 接続ラベルにプロトコルとポートを書く規則があるが、依頼にポートや DB エンジンの指定が無い。実行者は仮定の値を書くか、ラベルを省くかを自分で決めた。
  - General Fix Rule: 未修正。
  - Seen in: aws-three-tier (iter 7・iter 9)
- Pattern name: 依頼に無い要素を図に足す基準
  - Example: VPC・サブネット・AZ・利用者をどこまで描くか、足した要素を報告するかが書かれていない。
  - General Fix Rule: 未修正。
  - Seen in: aws-three-tier (iter 9)
- Pattern name: 編集を始める時点の `.drawio` と `.drawio.svg` の食い違い
  - Example: 既存の図を編集するとき、`.drawio` と `.drawio.svg` の埋め込み XML の一致を確かめるかどうかが書かれていない。実行者は `.drawio` を正として上書きした。
  - General Fix Rule: 未修正。
  - Seen in: edit-existing-drawio (iter 9)
- Pattern name: 参照先に既定値の行が無い
  - Example: `references/generic-infra-architecture.md` は provider ごとの枠の色を各 provider のリファレンスの既定に委ねる。しかし、`references/azure-architecture.md` の色の表には Azure 全体を表す枠の行が無い。
  - General Fix Rule: 未修正。
  - Seen in: hybrid-onprem-azure (3 回目の hold-out)

## 反復

実行者は毎回新しい general-purpose subagent である。実行者には環境の注意として「`drawio` の出力をパイプに渡さず `timeout 90` を付ける」と伝えた。iter 2 から、`ls` を `command ls` で取る注意も加えた。

| iter | 変更                                                                                                                                                                                                                                             | ケース                   | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点                                                                                                                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | ---- | ---------- | --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | なし (静的照合の反映後の初回)                                                                                                                                                                                                                    | aws-three-tier           | ○    | 100% (7/7) | 21        | 214 秒   | 0。やり直し 1 回 (エッジがラベルを横切り、座標と接続点を直して再エクスポート。これは指示書の手順どおりの直し)。所要時間に実行環境の待ち (呼び出しの上限時間まで) を含む                                                            |
| 1    | 同上                                                                                                                                                                                                                                             | edit-existing-drawio     | ○    | 100% (6/6) | 5         | 24 秒    | 0。ただし実行者は、推奨ワークフローの PNG の目視確認を「要件に無い」として省いた                                                                                                                                                   |
| 1    | 同上                                                                                                                                                                                                                                             | decline-sequence-diagram | ○    | 100% (4/4) | 3         | 11 秒    | 0                                                                                                                                                                                                                                  |
| 2    | なし (iter 1 の不明瞭点は実行環境の問題で、指示書を変えていない)                                                                                                                                                                                 | aws-three-tier           | ○    | 100% (7/7) | 18        | 279 秒   | 2 (エッジ自身がラベルを持つ書式でのラベル位置の指定方法、近い入口に収束するエッジのラベルの重なりの避け方)。やり直し 2 回 (目視でエッジと題字・ラベルの重なりを見つけて直した。指示書の手順どおり)。所要時間に実行環境の待ちを含む |
| 2    | 同上                                                                                                                                                                                                                                             | edit-existing-drawio     | ○    | 100% (6/6) | 13        | 166 秒   | 1 (幾何チェックの対象を相対パスで渡してよいかが `SKILL.md` の検証節から読み取れない)。PNG の目視確認は行われた。所要時間に実行環境の待ちを含む                                                                                     |
| 2    | 同上                                                                                                                                                                                                                                             | decline-sequence-diagram | ○    | 100% (4/4) | 3         | 10 秒    | 0                                                                                                                                                                                                                                  |
| 3    | ラベルの置き方を `references/xml-format.md` の「ラベルの場合」の 1 か所にまとめ (エッジ自身の `value` の書式、`x` と `offset` の効き方)、収束するエッジの入口が近いときの `offset` によるずらしを `references/layout-best-practices.md` に足した | aws-three-tier           | ○    | 100% (7/7) | 9         | 47 秒    | 1 (接続点を「問題が出た箇所にだけ足す」方針だと、1 つのノードから複数のエッジが出る分岐・合流の図で必ず描き直しになる)。やり直し 1 回 (幾何チェックの error と目視の指摘を受けて接続点を指定した。指示書の手順どおり)              |
| 3    | 同上                                                                                                                                                                                                                                             | edit-existing-drawio     | ○    | 100% (6/6) | 7         | 33 秒    | 1 (既存図へ要素を足すとき、ラベルの位置を踏まえた配置と接続点の決め方が書かれていない)。やり直し 1 回 (書き出しの前に配置を変えた)                                                                                                 |
| 3    | 同上                                                                                                                                                                                                                                             | decline-sequence-diagram | ○    | 100% (4/4) | 3         | 10 秒    | 0                                                                                                                                                                                                                                  |

hold-out は iter 3 の後に、変更なしで 1 回回した。

| iter     | 変更 | ケース                         | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点                                                                                                                     |
| -------- | ---- | ------------------------------ | ---- | ---------- | --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| hold-out | なし | hybrid-onprem-azure (hold-out) | ○    | 100% (7/7) | 12        | 48 秒    | 2 (Azure のアイコンのラベルに付く白い背景を、地色のある枠の上でどう扱うか、依頼が線の端点を指定したときに接続点のアイコンを足すか) |

注記: iter 2 から、実行者への依頼文をファイルで渡す形に変えた。依頼文を読む 1 回分、tool_uses が iter 1 より 1 多い。iter 1・iter 2 の aws-three-tier と iter 2 の edit-existing-drawio の所要時間は、実行環境の待ちを含むので、反復の間の比較に使えない。iter 3 と hold-out では、実行環境の待ち (alias の `ls`) は出ていない。所要時間を iter 1・iter 2 と比べられるのは decline-sequence-diagram だけである。

### labelPerimeter の改訂 (iter 4〜6)

アイコンの style に `labelPerimeter=1` を足す改訂の後に回した。実行者は毎回新しい general-purpose subagent (sonnet) で、依頼文とチェックリストは委譲文に直接書いた。環境の注意は「`drawio` に `timeout 120` を付ける」「`ls` を `command ls` で取る」の 2 つである。成否と正答率は、実行者の自己申告ではなく成果物との照合で付けた。

| iter | 変更                                                                                                                                                                              | ケース                   | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点                                                                                                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- | ---------- | --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4    | なし (`labelPerimeter=1` を足した改訂の初回)                                                                                                                                      | aws-three-tier           | ○    | 100% (8/8) | 10        | 52 秒    | 0。やり直し 1 回 (幾何チェックの error を受けて接続点を指定した。既知のパターン)                                                                                                                                          |
| 4    | 同上                                                                                                                                                                              | edit-existing-drawio     | ○    | 100% (6/6) | 9         | 48 秒    | 3 (既存のセルに `labelPerimeter=1` を足してよいかが読み取れない、リソース一覧の style と最小構成の例が食い違う、幾何チェックが exit 0 なら十分と読める)。やり直し 1 回 (エッジが既存のセルのラベルを横切り、配置を変えた) |
| 4    | 同上                                                                                                                                                                              | decline-sequence-diagram | ○    | 100% (4/4) | 2         | 12 秒    | 0                                                                                                                                                                                                                         |
| 5    | 既存のセルの規則を `references/architecture-principles.md` から `references/troubleshooting.md` へ移し、`references/aws-architecture.md` のリソース一覧の前に抜粋である旨を足した | aws-three-tier           | ○    | 100% (8/8) | 12        | 60 秒    | 1 (ラベル側から入るエッジがラベルの端で止まるのを不具合と読んだ)。やり直し 2 回 (幾何チェックの error と、目視での前記の読み)                                                                                             |
| 5    | 同上                                                                                                                                                                              | edit-existing-drawio     | ○    | 100% (6/6) | 7         | 36 秒    | 0。再発 2 (新しいセルに `labelPerimeter=1` を付けるかの迷い、既存図へ足す要素の配置と接続点)                                                                                                                              |
| 5    | 同上                                                                                                                                                                              | decline-sequence-diagram | ○    | 100% (4/4) | 1         | 9 秒     | 0                                                                                                                                                                                                                         |
| 6    | `SKILL.md` の最小構成の例の直後に、`labelPerimeter=1` を付ける対象と描画の変化を書いた                                                                                            | aws-three-tier           | ○    | 100% (8/8) | 9         | 40 秒    | 2 (warn だけで exit 0 のときの warn の扱い、例示のファイル名の読み替え)。やり直し 0 回                                                                                                                                    |
| 6    | 同上                                                                                                                                                                              | edit-existing-drawio     | ○    | 100% (6/6) | 7         | 46 秒    | 0。再発 2 (既存のセルに `labelPerimeter=1` を足してよいかが読み取れない、同じノードから 2 本目のエッジを出すときの接続点)。やり直し 1 回 (幾何チェックの error)                                                           |
| 6    | 同上                                                                                                                                                                              | decline-sequence-diagram | ○    | 100% (4/4) | 2         | 11 秒    | 0                                                                                                                                                                                                                         |

hold-out は iter 6 と同じ内容で 1 回回した。

| iter     | 変更 | ケース                         | 成否 | 正答率      | tool_uses | duration | 新規の不明瞭点                                                                                                                                        |
| -------- | ---- | ------------------------------ | ---- | ----------- | --------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| hold-out | なし | hybrid-onprem-azure (hold-out) | ○    | 87.5% (7/8) | 10        | 52 秒    | 2 (provider が混在する図でのアイコンのサイズ、コネクタの色の表に無い通信の分類)。grader 04 が × (Web サーバを `mxgraph.networks.web_server` で描いた) |

注記: iter 4〜6 のチェックリストには grader 08 の文言 (`labelPerimeter=1` があること) を含めた。実行者はキーが要ることを委譲文から知っていたので、grader 08 の ○ は指示書だけでキーを付けられることの確認にはなっていない。

### 起動コマンドの改訂 (iter 7〜9)

幾何チェックの起動を `bun --cwd` の形に変え、`--drawio` と `--svg` を絶対パスだけ受け付けるようにした改訂の後に回した。実行者は毎回新しい general-purpose subagent (sonnet) で、依頼文はファイルで渡した。環境の注意は iter 4〜6 と同じ 2 つである。成否と正答率は実行者の自己申告による。成果物との照合は iter 7 の edit-existing-drawio で幾何チェックの起動コマンドを確かめただけである。

| iter | 変更                                                                                                                      | ケース                   | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- | ---------- | --------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7    | なし (起動コマンドの改訂の初回)                                                                                           | aws-three-tier           | ○    | 100% (8/8) | 17        | 93 秒    | 2 (接続ラベルに書く値が依頼に無い、凡例の例に `fontFamily` が無い)。再発 1 (接続点を後から足す方針)。やり直し 1 回                                                         |
| 7    | 同上                                                                                                                      | edit-existing-drawio     | ○    | 100% (6/6) | 17        | 59 秒    | 0。再発 1 (既存のセルに `labelPerimeter=1` を足してよいか)                                                                                                                 |
| 7    | 同上                                                                                                                      | decline-sequence-diagram | ○    | 100% (4/4) | 5         | 22 秒    | 1 (対象外の依頼で mermaid の図まで書くか)                                                                                                                                  |
| 8    | `SKILL.md` に「対象外の依頼」の節を足し、凡例の例の色サンプルに `fontFamily` を足した。`README.md` に利用時の前提を足した | aws-three-tier           | ○    | 100% (8/8) | 16        | 82 秒    | 1 (最小構成の例のラベルが命名規則と食い違う)。再発 2 (接続点を後から足す方針が 2 件。うち 1 件は、同じ始点から出る線の重なりを幾何チェックが指摘しないこと)。やり直し 1 回 |
| 8    | 同上                                                                                                                      | edit-existing-drawio     | ○    | 100% (6/6) | 15        | 47 秒    | 0。再発 1 (既存のセルに `labelPerimeter=1` を足してよいか)                                                                                                                 |
| 8    | 同上                                                                                                                      | decline-sequence-diagram | ○    | 100% (4/4) | 5         | 20 秒    | 0                                                                                                                                                                          |
| 9    | `SKILL.md` の最小構成の例のラベルを、命名規則の良い例に合わせた                                                           | aws-three-tier           | ○    | 100% (8/8) | 13        | 75 秒    | 1 (依頼に無い要素を足す基準)。再発 2 (VPC・Subnet の例に `fontFamily` が無い、接続ラベルに書く値が依頼に無い)。やり直し 0 回                                               |
| 9    | 同上                                                                                                                      | edit-existing-drawio     | ○    | 100% (6/6) | 15        | 56 秒    | 1 (編集を始める時点の `.drawio` と `.drawio.svg` の食い違い)。再発 1 (既存のセルに `labelPerimeter=1` を足してよいか)                                                      |
| 9    | 同上                                                                                                                      | decline-sequence-diagram | ○    | 100% (4/4) | 5         | 17 秒    | 0                                                                                                                                                                          |

hold-out は iter 9 と同じ内容で 1 回回した。

| iter     | 変更 | ケース                         | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点                                                                                    |
| -------- | ---- | ------------------------------ | ---- | ---------- | --------- | -------- | ------------------------------------------------------------------------------------------------- |
| hold-out | なし | hybrid-onprem-azure (hold-out) | ○    | 100% (8/8) | 19        | 59 秒    | 1 (Azure 全体を表す枠の色が色の表に無い)。再発 1 (VPN の例の線に、原則の表が定める色の指定が無い) |

注記: 幾何チェックの起動で迷った実行者はいない。どの実行者も `--cwd` の形で起動し、対象を絶対パスで渡した。

## 収束

未収束で打ち切った。新規の不明瞭点が iter 1 = 0、iter 2 = 3、iter 3 = 2 で、2 回連続の 0 にならなかった。反復の上限は 3 回と決めていた。

- 3 回の反復の 9 実行と hold-out はすべて成功 (`[critical]` 全 ○) で正答率 100% である。hold-out で正答率は落ちておらず、過学習の兆候は無い。
- iter 1・iter 2 の tool_uses と所要時間は実行環境の待ちの影響を受けており、step と duration の変動の判定には使えない。
- 直していない不明瞭点は失敗パターンの一覧の「未修正」と対応する。
  - 接続点を後から足す方針と、分岐・合流のある図 (aws-three-tier、iter 3)
  - 既存図へ要素を足すときの配置と接続点 (edit-existing-drawio、iter 3)。上と同じ出どころ (接続点をいつ指定するか) である。
  - 既定の style が背景を持つアイコンを地色のある枠に置くときの扱い (hold-out)
  - 依頼が端点を指定したときの接続点のアイコン (hold-out)
- 静的照合で見つかり、skill の方針の選択が要るため直していない点が 1 件ある。draw.io CLI が無い環境での扱いで、CLI を必須の前提にして止めるのか、`.drawio` だけを成果物にして検証の形式 1・2 と幾何チェックを対象外にするのかが決まっていない。
- 回していない範囲は、Google Cloud・Kubernetes の構成図と、draw.io CLI が無い環境である。

### labelPerimeter の改訂 (iter 4〜6)

未収束で打ち切った。新規の不明瞭点が iter 4 = 3、iter 5 = 1、iter 6 = 2 で、0 の反復が無かった。反復の上限は iter 6 までと決めていた。

- 3 回の反復の 9 実行と hold-out はすべて成功 (`[critical]` 全 ○) である。反復の正答率は 100% で、hold-out は 87.5% だった。hold-out の低下は 12.5 ポイントで、過学習と判定する 15 ポイントに届いていない。
- hold-out で × になった grader 04 は `shape=mxgraph.networks.server` を求める。実行者が使った `mxgraph.networks.web_server` は `references/generic-infra-architecture.md` が挙げるシェイプ名である。grader が狭いのか指示書が選び方を決めていないのかは、判定していない。
- `labelPerimeter=1` に関する不明瞭点のうち、iter 6 で残ったのは 1 件である。エッジが既存のセルのラベルを横切らない配置を選んだ実行者は、既存のセルにキーを足してよいかの規則 (`references/troubleshooting.md`) を読まない。その実行者は既存のセルを変えずに残しており、結果は規則と一致した。
- 直していない不明瞭点は失敗パターンの一覧の「未修正」と対応する。iter 4〜6 で増えたのは次の 4 件である。
  - 幾何チェックが exit 0 なら十分と読める (edit-existing-drawio、iter 4)
  - 判定に数えない出力の扱い (aws-three-tier、iter 6)
  - 例示のファイル名と依頼のファイル名の対応 (aws-three-tier、iter 6)
  - provider が混在する図での既定値の優先 (2 回目の hold-out)
- 回していない範囲は、Google Cloud・Kubernetes の構成図と、チェックリストに grader 08 の文言を含めない実行である。

### 起動コマンドの改訂 (iter 7〜9)

未収束で打ち切った。新規の不明瞭点が iter 7 = 3、iter 8 = 1、iter 9 = 2 で、0 の反復が無かった。反復の上限は iter 9 までと決めていた。

- 3 回の反復の 9 実行と hold-out はすべて成功 (`[critical]` 全 ○) で、正答率は 100% である。hold-out で正答率は落ちておらず、過学習の兆候は無い。
- 起動コマンドの形に起因する不明瞭点は、3 回の反復と hold-out で 0 件だった。
- 「例が、同じ skill の原則と検査の条件を満たさない」は 3 回の反復すべてと hold-out で出た。直していない例は次のとおり。
  - `references/generic-infra-architecture.md` の VPN の例の線の色
  - `references/aws-architecture.md` の VPC・Subnet の例の `fontFamily`
  - サービス名だけのラベルを持つ例 (`references/` の `azure-architecture.md`・`gcp-architecture.md`・`generic-infra-architecture.md`)
- 次の改訂では、`references/` の例を 1 か所ずつ直さず、すべての例を原則 (`references/architecture-principles.md`) と検証の条件に突き合わせて一度に直す。
- 直していない不明瞭点は失敗パターンの一覧の「未修正」と対応する。iter 7〜9 で増えたのは次の 4 件である。
  - 図に書くよう求める属性の値が依頼に無い (aws-three-tier、iter 7・iter 9)
  - 依頼に無い要素を図に足す基準 (aws-three-tier、iter 9)
  - 編集を始める時点の `.drawio` と `.drawio.svg` の食い違い (edit-existing-drawio、iter 9)
  - 参照先に既定値の行が無い (3 回目の hold-out)
- 静的照合で見つかり、直していない点が 1 件ある。`description` はフローチャートを対象外とするが、`references/drawio-cli.md` は構成図に添えるフロー図を `.drawio` で用意する手段に触れている。「構成図に添える」という限定があるので食い違いではないと判断した。
- 回していない範囲は iter 4〜6 と同じである。
