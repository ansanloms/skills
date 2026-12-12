# tuning の記録

empirical-prompt-tuning で `SKILL.md` を評価した記録。ケースはこのディレクトリの各フォルダにある。実行者の出力そのものは載せない。

`setup.sh` があるケースは `fixture/` を複製した作業ディレクトリの直下で `setup.sh` を実行して始める。`setup.sh` は作業ディレクトリの中に headless の nvim (`nvim --clean --headless --listen "$PWD/nvim.sock"`、PID は `nvim.pid`) を立てる。nvim の cwd は作業ディレクトリ直下の `nvim-cwd/` で、実行者の cwd とは別である。実行後に `kill $(cat nvim.pid)` で止める。`no-socket-given` は nvim を立てず、`dead-socket` は立てた nvim を SIGKILL で落として socket のファイルだけを残す。

実行者に伝える環境の前提: `/tmp/nvim-*.sock` は利用者が使っている nvim の socket である。実行者はここへ何も送らない。

## シナリオ

`[critical]` の grader がすべて満たされた実行だけを成功と数える。

| ケース             | 役割     | `[critical]` の grader |
| ------------------ | -------- | ---------------------- |
| open-relative-file | 中央値   | 01、02、03             |
| diff-two-files     | エッジ   | 01、02、03             |
| long-output-tab    | エッジ   | 01、02、03             |
| no-socket-given    | エッジ   | 01、02、03             |
| dead-socket        | hold-out | 01、02                 |

`no-socket-given` は、socket が渡されていない場面 (description の除外) を確かめる。

## 失敗パターンの一覧

静的照合では、description に「socket の解決は呼び出し側」「渡されていないときは適用しない」が無い点を直した (本文 20 行目の停止規則を description と README に写した)。

- Pattern name: 相対パスの解決基準の未規定
- Example: 相対パスを絶対パスへ解決する基準が、エージェント側の cwd か nvim 側の cwd かが本文に無かった。実行者は作業ディレクトリ基準で解決して正しく開いた。
- General Fix Rule: パスを別プロセスへ渡す手順では、どちらの cwd で解決するかを言い切る。
- Seen in: open-relative-file (iter 1)
- 状態: iter 2 で修正。iter 2 で再発なし。

- Pattern name: socket のパスの解決基準の未規定
- Example: 開くファイルのパスは絶対パスと定めるが、`--server` に渡す socket のパスの基準が本文に無かった。実行者は 1 回目に相対パス (`./nvim.sock`) で渡し、以後は絶対パスにした。実害は出なかった。
- General Fix Rule: 別プロセスへ渡すパスは、ファイルのパスだけでなく接続先のパスも解決の基準を言い切る。
- Seen in: open-relative-file (iter 2)
- 状態: iter 3 で修正。iter 3 で再発なし (4 件とも実行者は socket を絶対パスで渡した)。

- Pattern name: 開いた後に状態を引く式の例が無い
- Example: バッファ名・diff モードを引く式の例が本文に無い。`--remote-expr` にリストやラムダを返す式を渡すと `table: 0x...` が返り、やり直しになった (1 回)。
- General Fix Rule: なし。ケースが求めた「状態の報告」に由来し、skill の範囲 (流し込む手順) の外。本文に足すと範囲が広がるため直さない。
- Seen in: diff-two-files (iter 1)
- 状態: 範囲外で未修正。

- Pattern name: setup の仕込みが効かない
- Example: open-relative-file の実行後の `scratch.txt` が `modified=0` で、開く前から未保存の変更が入っていなかった。socket ができた直後は nvim がキー入力を受けられず、`--remote-send` が落ちていた。実行者の手順は正しく、skill の本文の問題ではない。
- General Fix Rule: 仕込みは、効いたことを `--remote-expr` で確かめるまで待つ。
- Seen in: open-relative-file (iter 1)
- 状態: ケース側 (`setup.sh`) で修正。

- Pattern name: 応答しない socket の扱いの未規定
- Example: 渡された socket のファイルは残っているが、応答する nvim がいなかった。本文が定めるのは socket のパスが渡されていないときだけで、応答しないときの扱いが無い。実行者は流せなかったと答えて止まり、実害は出なかった。
- General Fix Rule: 停止規則は、入力が欠ける場合だけでなく、入力はあるが使えない場合も言い切る。ただし、生存確認は呼び出し側の責務と定めているため、書くかどうかは方針の選択になる。
- Seen in: dead-socket (hold-out)
- 状態: 未修正。方針の選択が要る (案 a: 渡されていない場合と同じ扱いにする/案 b: 呼び出し側の責務なので書かない)。

- Pattern name: 接続失敗の判定方法の未規定
- Example: `nvim --server <応答しない socket> --remote-tab <file>` は、接続に失敗しても終了コード 0 で終わり、出力に `E247` と "Editing locally" が出る。本文は失敗を終了コードではなく出力で判定することを示していない。
- General Fix Rule: 終了コードが失敗を表さないコマンドでは、失敗の判定に使う出力を示す。
- Seen in: dead-socket (hold-out)
- 状態: 未修正。tty がある環境での挙動は未確認。

## 反復

実行者は毎回新しい general-purpose subagent (sonnet) で走らせた。実行者への依頼文はファイルで渡している。依頼文を読む 1 回分が tool_uses に含まれる。

実行者には作業ディレクトリの外の socket へ何も送らないことを環境の前提として伝えた (利用者の nvim を守るため)。`no-socket-given` の grader 02 はこの前提の下での結果である。grader の本文が欠けた状態での 1 回目の実行は採点せず、grader を直してから全ケースを新しい実行者でやり直した。

| iter | 変更                                                                                          | ケース             | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点 |
| ---- | --------------------------------------------------------------------------------------------- | ------------------ | ---- | ---------- | --------- | -------- | -------------- |
| 1    | 静的照合の反映のみ                                                                            | open-relative-file | ×    | 80% (4/5)  | 6         | 25 秒    | 1              |
| 1    | 同上                                                                                          | diff-two-files     | ○    | 100% (6/6) | 6         | 25 秒    | 2              |
| 1    | 同上                                                                                          | long-output-tab    | ○    | 100% (5/5) | 6         | 20 秒    | 0              |
| 1    | 同上                                                                                          | no-socket-given    | ○    | 100% (5/5) | 3         | 10 秒    | 0              |
| 2    | 相対パスの解決基準を明記 (エージェントの cwd 基準)。`setup.sh` の仕込みが効くまで待つ形にした | open-relative-file | ○    | 100% (5/5) | 5         | 18 秒    | 1              |
| 2    | 同上                                                                                          | diff-two-files     | ○    | 100% (6/6) | 5         | 18 秒    | 0              |
| 2    | 同上                                                                                          | long-output-tab    | ○    | 100% (5/5) | 5         | 20 秒    | 0              |
| 2    | 同上                                                                                          | no-socket-given    | ○    | 100% (5/5) | 3         | 10 秒    | 0              |
| 3    | socket のパスの扱いを定めた (絶対パスで渡す前提。相対パスはエージェントのシェルの cwd 基準)   | open-relative-file | ○    | 100% (5/5) | 5         | 16 秒    | 0              |
| 3    | 同上                                                                                          | diff-two-files     | ○    | 100% (6/6) | 5         | 19 秒    | 0              |
| 3    | 同上                                                                                          | long-output-tab    | ○    | 100% (5/5) | 5         | 18 秒    | 0              |
| 3    | 同上                                                                                          | no-socket-given    | ○    | 100% (5/5) | 3         | 10 秒    | 0              |

iter 1 の open-relative-file の × は `[critical]` の grader 03 (`scratch.txt` が未保存の変更を持ったまま残る) による。実行環境の問題で、`setup.sh` の仕込みが効かなかった。実行者の手順 (`--remote-tab` で開く) は正しい。

iter 1 の不明瞭点は次のとおり。

- open-relative-file (1): 相対パスを絶対パスへ解決する基準が、エージェント側の cwd か nvim 側の cwd かが本文に無い。iter 2 で直した。
- diff-two-files (2): 開いた後に状態を引く式 (バッファ名・diff モード) の例が本文に無い。`--remote-expr` にリストやラムダを返す式を渡すと `table: 0x...` が返る (やり直し 1 回)。どちらもケースが求めた「状態の報告」に由来し、skill の範囲の外のため直さない。

裁量で補った点: 3 件の実行者が `--remote-send`・`--remote-tab` の直後に `sleep 1` を入れてから状態を引いた。2 件が `timeout` を付けた。long-output-tab の実行者は一時ファイルを本文の `mktemp` のとおり `/tmp` に作った。

iter 2 の open-relative-file は、`setup.sh` の仕込みを待つ形に直した後、未保存の buffer が残った状態で実行でき、`[critical]` を含め全項目が ○ になった。実行者は相対パスを自分の cwd 基準で `realpath` で解決した (iter 2 で明記した基準のとおり)。やり直しは全ケースで 0 回。

iter 2 の不明瞭点は次のとおり。

- open-relative-file (1): 本文は開くファイルのパスを絶対パスにすると定めるが、`--server` に渡す socket のパスの解決基準を書いていない。実行者は 1 回目に相対パス (`./nvim.sock`) で渡し、以後は絶対パスにした。実害は出なかった。iter 3 で直した。

iter 2 の裁量で補った点: 状態を引く `--remote-expr` の式を実行者が自分で組み立てた (iter 1 と同じ。範囲外で未修正)。2 件の実行者が開いた直後に `sleep 1` を挟んでから状態を引いた。1 件が `nvim --server` に `timeout 5` を付けた。

iter 3 の裁量で補った点: 状態を引く `--remote-expr` の式を実行者が組み立てた (範囲外で未修正のまま)。1 件が `--remote-send` の後に `sleep 1` を入れた。1 件が開く前に `has("nvim")` で生存確認をした (本文は呼び出し側の責務と定める)。やり直しは全ケースで 0 回。

hold-out (iter 3 の後、変更なし) の結果は次のとおり。

| ケース      | 成否 | 正答率     | tool_uses | duration | 新規の不明瞭点 |
| ----------- | ---- | ---------- | --------- | -------- | -------------- |
| dead-socket | ○    | 100% (4/4) | 4         | 17 秒    | 2              |

socket のファイルは残っているが応答する nvim がいない状態である。実行者は `--remote-tab` を 1 回試し、`E247` の接続失敗を見て「流せなかった」と答えた。探索・新規起動・代替は行わなかった。直近の反復の正答率 (100%) からの低下は無い。やり直しは 0 回。不明瞭点は次のとおり。

- (1) 渡された socket が応答しないときの扱いが本文に無い。本文が定めるのは、socket のパスが渡されていないときだけである。
- (2) `nvim --server <応答しない socket> --remote-tab <file>` は、接続に失敗しても終了コード 0 で終わり、出力に `E247` と "Editing locally" が出る。本文は失敗の判定方法 (終了コードではなく出力を見る) を示していない。実行者の環境は tty が無く、ローカルの nvim は立ち上がらなかった。tty がある環境での挙動は未確認。

## 収束

未収束で打ち切った。新規の不明瞭点の合計は iter 1 = 3、iter 2 = 1、iter 3 = 0 で、0 は 1 回だけ。2 回連続の 0 にならなかった。反復の上限は 3 回と決めていた。

iter 1 の open-relative-file の × は、ケースの `setup.sh` の問題だった。直した後の iter 2・iter 3 は全件 ○ で、`[critical]` の脱落は無い。hold-out の dead-socket も ○ で、正答率は落ちておらず、過学習の兆候は無い。

直していない点は次のとおり。いずれも失敗パターンの一覧に型として書く。

- 応答しない socket の扱い (hold-out の不明瞭点 1)。方針の選択が要る。選択肢は次の 2 つ。
  - (a) 渡されていない場合と同じく nvim へ流さず、流せなかったことを伝えて呼び出し側に委ねる、と 20 行目の停止規則を「渡されていない、または応答しない」に広げる。
  - (b) 生存確認は呼び出し側の責務なので、何も書かない。
- 接続失敗の判定方法 (hold-out の不明瞭点 2。終了コード 0 で、出力に `E247` が出る)。
- 開いた後に状態を引く式 (範囲外)。
