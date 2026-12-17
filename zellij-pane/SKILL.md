---
name: zellij-pane
description: 呼び出し側から渡された zellij のセッション名を使い、`zellij action` でそのセッション内のペインを特定し、表示を読み取り、承認済みのコマンドを送り込む具体手順。「右下のペインの出力を読んで」「左のペインで npm test を実行して」のように、ユーザの zellij のペインを対象にする場面で使用する。セッションの検出・選択は呼び出し側の責務で、セッション名が渡されていないときは適用しない (zellij action を打たず、その旨を伝えて終える)。結果が欲しいだけのコマンド実行は Bash ツールで足りるため使わない。
---

# zellij ペイン操作 (セッション名経由)

呼び出し側から渡されたセッション名の zellij セッションで、ペインを特定して表示を読み、必要ならコマンドを送り込む。zellij 0.46.0 の挙動に基づく。

## セッション名の受け取り

この skill はセッション名が与えられている前提で動く。セッションの検出・選択は呼び出し側が済ませている。

呼び出し側はこの skill を使うと決めた側を指す。上位のルールやエージェントのこともあれば、ユーザ本人のこともある。

次の手順では渡されたセッション名を `$session` に入れて使う。

```sh
session="<呼び出し側から渡されたセッション名>"
```

- セッション名が渡されていない場合、この skill は適用できない。`zellij action` を一切実行せず、セッション名の指定を呼び出し側に求めて終える。`zellij list-sessions` で自分で探さない。
  - 理由: 複数のセッションが動いている環境では、どれがユーザの見ているセッションかを skill 側では決められず、別のセッションのペインに書き込むと他の作業を壊す。
- 渡されたセッションが応答しない (コマンドが失敗する、タイムアウトする) 場合も、他のセッションを探したり新しく作ったりしない。応答しなかったことを呼び出し側へ伝え、どのセッションを使うかの判断を委ねて終える。

## コマンドの形

すべての `zellij action` を次の形で打つ。

```sh
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action <サブコマンド> ...
```

- `env -u ZELLIJ ZELLIJ_SESSION_NAME="$session"`: 呼び出し側の shell は別の zellij セッションのペイン内にあることがある。そこで設定された `ZELLIJ` を残すと、`$session` の指定が効かない恐れがある。
- `timeout 5`: セッションが応答しないとき、`zellij action` は何も出力せずに待ち続けるため。

存在しないセッション名に対する出力は次のとおり。標準出力も標準エラーも空で、`timeout` が打ち切った終了コード 124 だけが返る。

```text
$ env -u ZELLIJ ZELLIJ_SESSION_NAME="eval-zellij-pane-none-example" timeout 5 zellij action list-tabs --json
(標準出力・標準エラーとも空)
exit code: 124
```

(セッション名は架空の名前に置き換えた)

出力が空で終了コードが 124 なら、セッションが応答しなかったと判定する。ほかのセッションを探さず、応答しなかったことを呼び出し側へ返す。

`--pane-id` は常に明示する。理由: 省略すると、操作の対象がフォーカス中のペインになる。

## ペインの特定

### 1. 表示中のタブを決める

```sh
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action list-tabs --json
```

```json
[{"position": 0, "name": "Tab #1", "active": true, "tab_id": 0}]
```

(実出力から `position`・`name`・`active`・`tab_id` に絞った。ほかのキーは省略)

- `active` が `true` のタブがユーザに見えているタブ。その `tab_id` を次で使う。
- どのタブも `active` が `false` なら、client が attach していないセッションで、表示中のタブが分からない。タブが 1 つならそれを使う。複数なら、タブ名の一覧を示して呼び出し側に返す。

### 2. タブ内のペインを絞る

```sh
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action list-panes --json --all
```

```json
[
  {
    "id": 0,
    "is_plugin": true,
    "is_suppressed": true,
    "is_selectable": true,
    "tab_id": 0
  },
  {
    "id": 0,
    "is_plugin": false,
    "is_focused": true,
    "is_floating": false,
    "is_suppressed": false,
    "is_selectable": true,
    "exited": false,
    "title": "env -i PATH=/usr/bin:/bin TERM=xterm bash -c echo ALPHA-7Q3; ...",
    "pane_x": 0,
    "pane_y": 0,
    "pane_rows": 50,
    "pane_columns": 25,
    "terminal_command": "env -i PATH=/usr/bin:/bin TERM=xterm bash -c echo ALPHA-7Q3; ...",
    "pane_command": "bash --norc --noprofile -i",
    "pane_cwd": "/home/user/work",
    "tab_id": 0,
    "tab_position": 0,
    "tab_name": "Tab #1"
  },
  {
    "id": 2,
    "is_plugin": false,
    "is_focused": false,
    "is_floating": false,
    "is_suppressed": false,
    "is_selectable": true,
    "exited": false,
    "title": "env -i PATH=/usr/bin:/bin TERM=xterm bash -c echo CHARLIE-2X8; ...",
    "pane_x": 25,
    "pane_y": 25,
    "pane_rows": 25,
    "pane_columns": 25,
    "terminal_command": "env -i PATH=/usr/bin:/bin TERM=xterm bash -c echo CHARLIE-2X8; ...",
    "pane_command": "bash --norc --noprofile -i",
    "pane_cwd": "/home/user/work",
    "tab_id": 0,
    "tab_position": 0,
    "tab_name": "Tab #1"
  }
]
```

(実出力から要るキーに絞り、`title` と `terminal_command` は途中を省略した。1 つ目の plugin ペインは別のセッションの実出力から取った。右上のペイン (`id: 1`) は省略した。`pane_cwd` は架空のパスに置き換えた)

- `tab_id` が手順 1 で決めたタブと一致するものに絞る。
- `is_plugin` が `true` のもの (タブバー・ステータスバー等) を除く。plugin と terminal は `id` の番号空間が別で、同じ番号が両方に出る。plugin ペインが 1 つも無い出力 (レイアウトにタブバー等が無い場合) もあり、その場合は除く対象が無いだけで手順は変わらない。
- `is_floating`・`is_suppressed` が `true` のもの、`exited` が `true` のものも除く。理由: 画面に見えているペインではない、または終了したコマンドの残骸である。ユーザが「フローティングのペイン」を明示した場合だけ、`is_floating` のものを残す。
- `--pane-id` には `terminal_<id>` の形で渡す (例: `terminal_2`)。数字だけだと terminal として解釈されるが、plugin と取り違えないよう接頭辞を付ける。

### 3. 指定に合うペインを選ぶ

- 位置の指定 (「右下」「左」「上」等) は、絞ったペインの `pane_x`・`pane_y`・`pane_rows`・`pane_columns` で解く。
  - 右端は `pane_x + pane_columns`、下端は `pane_y + pane_rows`。右端が最大のペインが「右」の列、下端が最大のペインが「下」の段にある。
  - 「右下」は右端と下端がともに最大のペイン。「左」は `pane_x` が最小、「上」は `pane_y` が最小のペイン。
  - 理由: 右側だけが縦に割れていないレイアウトでは、右のペインの `pane_x` と `pane_y` がともに最大にならない。
  - 該当するペインが複数ある場合 (「右」に上下 2 つ等) は、下の一意に決まらない場合として扱う。
  - ペインが 1 列しかなければ「左」と「右」は区別できない。
- タイトルや実行コマンドでの指定 (「vim が動いているペイン」「npm run dev のペイン」等) は、`title`・`terminal_command`・`pane_command` で解く。`terminal_command` はペインを起動したコマンド。`pane_command` は前面のプログラムを示すことがあるが、切り替わりの反映が数秒遅れ、`less` が前面でも shell のままのことがある。`pane_command` だけで決めず、`dump-screen` で画面も見る。
- 一意に決まらない場合は、操作せずに候補 (`id`・`title`・`pane_command`・座標) を示して呼び出し側へ返す。一意に決まらないとは、複数が該当する、または 1 つも該当しないことを指す。理由: 書き込みは取り消せず、読み取りでも別のペインの内容を報告すると誤情報になる。

## 読み取り

```sh
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action dump-screen --pane-id terminal_2
```

- 既定は表示中の範囲 (ビューポート) だけを標準出力へ出す。画面の外へ流れた行も要るときは `--full` を付ける (スクロールバックを含む)。
- `--ansi` を付けると色の指定が入る。内容を読むだけなら付けない。
- 存在しない pane id を渡しても、エラーにならない。標準エラーは空で終了コードは 0、標準出力には空行が 1 行だけ出る。終了コードでも標準エラーでも存在しないペインと判定できないので、`list-panes` に載っている id だけを `--pane-id` に渡す。載っていない id の出力は、ペインの内容として報告しない。

```text
$ env -u ZELLIJ ZELLIJ_SESSION_NAME="eval-zellij-pane-example" timeout 5 zellij action dump-screen --pane-id terminal_99
(標準出力は空行 1 行、標準エラーは空)
exit code: 0
```

(セッション名は架空の名前に置き換えた。このセッションに `terminal_99` は無い)

- 対象のペインの内容として報告するのは、そのペインの `dump-screen` の出力だけにする。ほかのペインの表示を混ぜない。

## 書き込み

ペインへ送った入力は取り消せない。送り先の shell はユーザのもので、Bash ツールの権限確認を通らずにユーザの権限で実行される。呼び出し側がユーザの承認を得ている場合だけ、この節を行う。承認は「送ってよい」という許可であって、次の「送る前に確かめる」を省く理由にならない。理由: 承認の時点では、ペインで pager が動いている等の状態を、ユーザも把握していないことがある。

### 送る前に確かめる

1. `dump-screen` で、末尾の行 (空行を除く) がプロンプトだけで空か。入力途中の文字列があると、送った文字列が後ろに連結される。
   - `clear` の後のように、プロンプトの後ろに空行が並ぶ出力がある。空行は読み飛ばし、最後に文字がある行で判定する。
   - `dump-screen` は行末の空白を出力しないため、空のプロンプトは `$` のようにプロンプトの文字列だけの行になる。末尾の行がプロンプトの文字列だけで、その後ろに文字が無ければ空と判定する。
   - プロンプトの文字列は shell の設定で変わるので、それより上の行に出ているプロンプトと見比べて判断する。
2. 送り先が意図した shell か。`dump-screen` の画面の内容で、ssh 先・TUI・pager (`less` 等)・エディタが前面にないかを見る。これらが前面にあると、送った文字列はコマンドではなくキー操作として解釈されるか、リモートで実行される。
   - `pane_command` は補助にとどめる。理由: `less` や `sleep` が前面にあっても、`pane_command` は shell のままだったり、反映が数秒遅れたりする。

どちらかに当てはまらなければ、何も送らずに状態 (ペインの画面の内容と `pane_command`) を呼び出し側へ返す。前面のプログラムを `send-keys` で勝手に終了させない。

### 送る

```sh
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action write-chars --pane-id terminal_2 'echo hello'
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action dump-screen --pane-id terminal_2
env -u ZELLIJ ZELLIJ_SESSION_NAME="$session" timeout 5 zellij action send-keys --pane-id terminal_2 Enter
```

- 文字列は `write-chars` で入れ、実行は `send-keys` の `Enter` を別に送る。
  - 間に `dump-screen` を挟み、プロンプト上の文字列が送ったものと一致するかを確かめてから Enter を送る。長い文字列が折り返されて複数行に表示されている場合は、行をつないで比べる。一致しなければ Enter を送らず、状態を呼び出し側へ返す。
  - 理由: 実行後は取り消せない。確かめるには実行前に文字列を画面に残しておく必要がある。
- 文字列は 1 行にする。
  - 理由: `write-chars` は、改行を含む文字列を送ると改行の時点でその行が実行される。`paste` も、bracketed paste に対応しない shell では同じ。
  - 複数のコマンドは 1 行ずつ送る。
- 引用符・`$`・`!` は、送る前にローカルの shell が解釈しないよう単一引用符で囲む。
  - 文字列が単一引用符を含む場合は `'\''` でつなぐ。例: `grep 'foo' file` を送るには `'grep '\''foo'\'' file'` を渡す。単一引用符で囲んだまま内側に単一引用符を書くと、ローカルの shell が外し、承認された文字列と違うものが送られる。
  - ペイン側の shell も解釈する (bash の `!` による履歴展開等) ので、その shell で意味を持つ文字を含むコマンドは、送り先の画面で意図どおりに実行されたか読み返す。
- キーは 1 キーを 1 引数で渡す (`"Ctrl c"`・`"F1"`・`Enter`・`Esc`)。Esc のキー名は `Esc` で、`Escape` は受け付けられない。

### 結果を読む

送った後に `dump-screen` で結果を読む。コマンドが終わるのを待つ必要があるときは、間隔を空けて (1〜2 秒) `dump-screen` を読み直し、プロンプトが戻っていれば終わったと判断する。回数の上限を決め、超えたら実行中のまま現状を報告する。

`zellij subscribe` と `zellij action watch-pane` は使わない。`subscribe` は自分では終了せず、client が attach していないセッションでは最初の 1 回以外の更新が届かない。`watch-pane` は即座に戻り、完了の通知は標準出力に出ない。

### 報告に書く

送った文字列とキー操作、送り先のセッション名と pane id を報告に書く。書き込んだ後にペインの画面を読んで確かめた結果も添える。
