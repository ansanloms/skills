---
name: discord
description: >-
  同梱の CLI (`discord` サブコマンド群) で Discord の REST API を叩き、サーバ (ギルド) を操作する手順。メッセージの送信 (添付ファイル付き・2000 文字超の分割送信を含む)・取得・検索、添付ファイルの読み取り、自分の投稿の編集・削除、メッセージのピン止め・解除、リアクション付与、スレッドの作成・名前変更、チャンネルやメンバーの一覧・検索が対象。「Discord にメッセージを送る」「チャンネルの発言を読む」「スレッドを立てる」「スレッド名を変える」「メンバーを検索する」「さっきの投稿を直して」「自分の投稿を消して」「この投稿をピン止めして」「ピンを外して」「画像を付けて送って」などで使う。
  bot トークンは環境変数 DISCORD_BOT_TOKEN から CLI が読み、コマンドラインには出ない。`Bash(npx --no --prefix "<scripts の絶対パス>" -- discord *)` で事前許可できる。環境変数 DISCORD_ALLOWED_GUILD_IDS で書き込み系の送り先ギルドを制限できる。メッセージ検索の API は bot に無いため、履歴を取得して jq でフィルタする。
  対象は bot トークンで操作できる範囲のサーバ機能。レート制限 (429) の待機は CLI が自動で行い、5xx・タイムアウトの再試行は読み取り (GET) に限る。書き込みは重複を避けるため再試行しない。ユーザ DM や OAuth が要る操作と Gateway (リアルタイム受信) は扱わない。interaction の発行 (slash command の実行、ボタンや select の操作、modal の送信) もできない。
---

# Discord REST API 操作

同梱の CLI (`discord <サブコマンド>`) で Discord の REST API (`https://discord.com/api/v10`) を叩き、サーバ (ギルド) のチャンネル・メッセージ・スレッド・メンバーを操作する手順。bot トークンで通常の Bot ができる範囲を対象とし、ユーザ DM・OAuth 専用エンドポイント・Gateway (WebSocket でのリアルタイムイベント受信) は扱わない。interaction の発行 (slash command の実行、ボタンや select の操作、modal の送信) もできない (「注意」を参照)。

CLI は Discord の応答 body を JSON でそのまま標準出力へ出す。トークンは CLI が環境変数から読むので、コマンドラインにも出力にも現れない。

## scripts の絶対パスを確定する

この skill のコマンドは `discord/scripts` を `npx --no --prefix` に指定して実行する。`--no` は未インストールのパッケージを registry から取りに行かないための指定で、bin 名が汎用名のため必須。`--` も必須で、無いと npm 11 が `--config` 等のフラグを自分の設定として取り込む。

パスは変数に代入せず、最初に 1 度だけ次のコマンドで絶対パスを確定し、以降の各コマンド例ではその結果をそのままリテラルで書き下す。理由: エージェントのシェルはコール間で cwd・変数を失う。

```sh
for d in "$PWD/.claude/skills/discord" "$HOME/.claude/skills/discord" "$PWD/discord"; do
  if [ -d "$d/scripts" ]; then
    echo "$d/scripts"
  fi
done
```

- この skill のリポジトリ本体 (`ansanloms/skills`) 内で作業している場合は `$PWD/discord/scripts` がヒットする。
- 複数ヒットしたら先に見つかったものを使う。
- 0 件のときは実際のインストール先を確認してから進める (推測でパスを組み立てない)。
- 以降のコマンド例中の `<scripts の絶対パス>` はここで確定した絶対パスに読み替える。呼び出すたびにこのパスをリテラルで書き下し、変数には入れない。
- この探索コマンドは `$PWD`・`$HOME` の展開と `for` を含むので、下の「実行形式と事前許可」の許可規則には当たらず、実行するたびに承認が要る。承認を出す人がいない実行形態 (Agent SDK・`claude -p`) では、呼び出し側が scripts の絶対パスを与え、この探索を省く。

## 実行形式と事前許可

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord <サブコマンド> [--オプション 値 ...]
```

- Node.js 24 以上が要る。
- 依存 (gunshi・`@discordjs/rest`・`discord-api-types`) は `<scripts の絶対パス>/node_modules` が無いときに `npm ci --omit=dev --prefix "<scripts の絶対パス>"` で入れる。
  - devDependencies は実行に不要なので入れない。
  - `--prefix` は bin の解決先を指定するだけで、CLI の cwd は呼び出し元のまま変わらない。
- サブコマンドの一覧は `npx --no --prefix "<scripts の絶対パス>" -- discord --help`、各サブコマンドのオプションは `... -- discord <サブコマンド> --help` で見られる。
- 変数展開 (`${DISCORD_BOT_TOKEN}`) を含む Bash は Claude Code が許可規則を提案せず、事前許可も効かない。この CLI はトークンを env から読むので、コマンドラインに変数展開が要らず、次の許可規則で事前許可できる (`settings.json` の `permissions.allow`)。

  ```json
  "Bash(npx --no --prefix \"<scripts の絶対パス>\" -- discord *)"
  ```

  `<scripts の絶対パス>` は上で確定した値に置き換える。この規則は書き込み系を含むすべてのサブコマンドを許可する。書き込みの送り先を絞りたいときは `DISCORD_ALLOWED_GUILD_IDS` を併用する。

  規則が適用される実行形態は、規則を置く場所によって変わる。project の `.claude/settings.json` に置いた `permissions.allow` は、そのフォルダの workspace trust を受け入れた後にだけ適用される。Agent SDK と `claude -p` は信頼のダイアログを出さないので、信頼していないフォルダでは project の allow 規則が使われない (deny と ask は信頼に関係なく適用される)。
  - 対話のセッションで使う: project の `.claude/settings.json` に置いてよい。
  - Agent SDK・`claude -p` から使う: user settings (`~/.claude/settings.json`。`CLAUDE_CONFIG_DIR` を設定しているなら `$CLAUDE_CONFIG_DIR/settings.json`) に置く。または対象のフォルダを信頼済みにする (`~/.claude.json` の `projects["<path>"].hasTrustDialogAccepted` を `true` にする。`<path>` はリポジトリのルート)。

  出典: Claude Code のドキュメント <https://code.claude.com/docs/en/permissions> の「Project allow rules and workspace trust」「What runs before you trust a folder」。

- すべての ID (`--guild`・`--channel`・`--message`・`--thread`) は数字の文字列。CLI は数字以外を受け付けず、URL を組み替えるような値は送信前に弾く。

## 情報源

- API リファレンス: <https://discord.com/developers/docs/reference>
- チャンネル: <https://discord.com/developers/docs/resources/channel>
- メッセージ: <https://discord.com/developers/docs/resources/message>
- ギルド (メンバー含む): <https://discord.com/developers/docs/resources/guild>
- レート制限: <https://discord.com/developers/docs/topics/rate-limits>
- interaction: <https://discord.com/developers/docs/interactions/receiving-and-responding>

## 前提条件

- bot トークンが要る。Discord Developer Portal の Bot ページで発行する。
- 環境変数:

  | 変数名                      | 必須 | 意味                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | --------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `DISCORD_BOT_TOKEN`         | 必須 | bot トークン。CLI だけが読む。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
  | `DISCORD_ALLOWED_GUILD_IDS` | 任意 | 書き込み系の送り先を許可するギルド ID のカンマ区切り (例: `111,222`)。設定すると、書き込み系 (`send`・`edit`・`delete`・`react`・`pin`・`unpin`・`thread-create`・`thread-rename`) は送り先チャンネル (`--channel`。`thread-rename` は `--thread`) を書き込み前に `GET /channels/{id}` で引き、その `guild_id` が一覧に含まれるときだけ実行する。DM など `guild_id` の無いチャンネルは拒否する。未設定または空なら制限しない。ID が 1 つも取れない値 (`,` 等) は、すべて拒否として扱う。読み取り系は制限しない。 |

- トークンはコマンドラインや引数に書かない。会話への貼り付けやコミットも避ける。CLI は標準出力・標準エラー出力のどちらにもトークンを出さない。
- `DISCORD_BOT_TOKEN` が未設定・空のときは `環境変数 DISCORD_BOT_TOKEN が未設定` で exit 1 になる。設定をユーザに依頼する。依頼には次の 3 点を含める。
  - 設定方法の例 (`export DISCORD_BOT_TOKEN='<token>'` 等)
  - トークンを会話に貼らない旨
  - 設定後にこちらで処理を再開する旨
  - 再開後に実行する手順の要約を添えてもよい。
- 環境変数の供給元は呼び出し側の環境に依存する。シェルで `export` しても、それを実行したプロセスに `DISCORD_BOT_TOKEN` が届かない構成 (設定ファイル経由で別プロセスの環境に注入している等) もある。`export` の依頼で解決しない場合は、その環境でのトークン設定方法をユーザに確認する。
- 環境に同等機能の別ツール (MCP の Discord ツール等) が同居していても、この skill が発動した場面では本手順 (同梱 CLI) を使う。CLI がトークン未設定等の前提条件で止まった場合も別ツールへフォールバックせず、設定を依頼して待つ。理由: 別ツールは別の bot・別の権限で動いている可能性があり、混用すると対象サーバや権限が本手順の想定と食い違う。
- bot が対象サーバに参加していること。操作には対応する権限 (例: メッセージ送信に Send Messages、スレッド作成に Create Public Threads) が要る。権限不足は `403 Missing Permissions` で返る。
- メンバー一覧 (`members`) には Privileged Gateway Intent の Server Members Intent を Developer Portal で有効化する必要がある。検索 (`members-search`) はこの intent 無しでも通る。
- Message Content Intent について、実機で次の挙動を観測した (2026-12-01)。公式ドキュメントの該当箇所は確認していない。
  - この intent を有効にしていない bot のトークンで履歴を取得すると、その bot への mention を含まない他者の投稿は `content` が空文字で返った。
  - その bot への mention を含む投稿と、bot 自身の投稿は本文が返った。
  - intent を有効にしている別の bot のトークンでは、同じ投稿の本文が返った。
  - 取得したメッセージの本文が空で返る場合は、Developer Portal の Bot のページで Message Content Intent が有効かを確かめる。
- `guild_id`/`channel_id`/`message_id` は呼び出し側のコンテキスト (システムプロンプトのテンプレート変数、ユーザ提示の URL 等) から得る。
  - Discord の URL `https://discord.com/channels/{guild_id}/{channel_id}/{message_id}` の各セグメントがそれにあたる。
  - 判別できない場合はユーザに確認する。
  - 推測で組み立てない。
- 以降のコマンド例に出てくる `<GUILD_ID>`・`<CHANNEL_ID>`・`<MESSAGE_ID>`・`<THREAD_ID>` はプレースホルダであり、シェル変数として代入して使い回すものではない。
  - 実行時は得た値をリテラルで書き下す。
  - ツール呼び出しをまたぐとシェル変数は保持されず、次の呼び出しでは空文字に展開されて別のエンドポイントを叩く。
  - `DISCORD_BOT_TOKEN` は CLI が env から読むので、コマンドに書かない。

## 出力の基本形

- 成功: Discord の応答 body を JSON (インデント 2) で標準出力へ出す。絞り込みは呼び出し側の `jq` で行う。
- `204 No Content` (リアクション付与・削除・ピン止め・解除) は body が無く、何も出力せず exit 0 で終わる。
- 失敗: 標準エラー出力にエラーを出して exit 1 になる。形は「異常系」を参照。
- snowflake ID (チャンネル・メッセージ・ユーザ等の ID) は 64bit 整数だが、応答では文字列で返る。`jq` でも文字列のまま扱う (`-r` で文字列を取り出す)。理由: 数値化すると桁落ちする。
- サブコマンドと API の対応は次のとおり。

| サブコマンド       | 主なオプション                                                                    | API                                                                  |
| ------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `me`               | なし                                                                              | GET /users/@me                                                       |
| `channels`         | `--guild`                                                                         | GET /guilds/{g}/channels                                             |
| `channel`          | `--channel`                                                                       | GET /channels/{c}                                                    |
| `send`             | `--channel`、`--content` または `--content-file`、`--reply-to`、`--file` (複数可) | POST /channels/{c}/messages                                          |
| `messages`         | `--channel`、`--limit`、`--before` / `--after` / `--around`                       | GET /channels/{c}/messages                                           |
| `message`          | `--channel`、`--message`                                                          | GET /channels/{c}/messages/{m}                                       |
| `edit`             | `--channel`、`--message`、`--content` または `--content-file`                     | PATCH /channels/{c}/messages/{m}                                     |
| `delete`           | `--channel`、`--message`                                                          | DELETE /channels/{c}/messages/{m}                                    |
| `react`            | `--channel`、`--message`、`--emoji`                                               | PUT /channels/{c}/messages/{m}/reactions/{emoji}/@me                 |
| `pin` / `unpin`    | `--channel`、`--message`                                                          | PUT / DELETE /channels/{c}/messages/pins/{m}                         |
| `pins`             | `--channel`、`--limit`、`--before`                                                | GET /channels/{c}/messages/pins                                      |
| `thread-create`    | `--channel`、`--name`、`--message`、`--type`、`--auto-archive`                    | POST /channels/{c}/threads または /channels/{c}/messages/{m}/threads |
| `thread-rename`    | `--thread`、`--name`                                                              | PATCH /channels/{thread}                                             |
| `threads-active`   | `--guild`                                                                         | GET /guilds/{g}/threads/active                                       |
| `threads-archived` | `--channel`、`--private`、`--before`                                              | GET /channels/{c}/threads/archived/(public または private)           |
| `members`          | `--guild`、`--limit`、`--after`                                                   | GET /guilds/{g}/members                                              |
| `members-search`   | `--guild`、`--query`、`--limit`                                                   | GET /guilds/{g}/members/search                                       |

数値・列挙のオプションは CLI が範囲を検証してから送る (範囲外は API を呼ばずに exit 1)。`--before` (`pins`・`threads-archived`) は ISO 8601 の日時 (例 `2026-12-03T00:00:00Z`) でないと同様に拒否する。

定義に無いオプション (綴り違い・camelCase の `--replyTo` 等。正しくは `--reply-to`) は、API を呼ばずに exit 1 で拒否する。引数の解釈エラー (値の欠落等) も 1 行を標準エラー出力へ出して exit 1。

## 実レスポンスの出所

このあとの「実レスポンス例」は CLI に切り替える前に Discord の API へ直接リクエストして得た生の応答である。各例の「取得コマンド」はその出所を示す記録で、現在の手順ではない。現在は対応する CLI サブコマンドを使う。CLI は応答 body をそのまま出力するので、形は同じである。この環境には `DISCORD_BOT_TOKEN` が無く、CLI で取り直した実サンプルは持たない (CLI 固有の出力は「CLI 固有の出力」節を参照)。

## チャンネル一覧

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord channels --guild <GUILD_ID> \
| jq -r '.[] | {id, name, type, parent_id}'
```

- ギルド内の全チャンネルを返す。`type` は数値で表される (0 = テキスト/2 = ボイス/4 = カテゴリ/5 = アナウンス/11 = パブリックスレッド/15 = フォーラムなど)。
- スレッドはこの一覧に含まれないことがある。既存スレッドの `id` を名前から引く手順は「既存スレッドの ID 解決」を参照。

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/guilds/${GUILD_ID}/channels" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"` (`GUILD_ID` は環境変数 `DISCORD_GUILD_ID` の値)

```json
[
  {
    "id": "<CATEGORY_ID>",
    "name": "Text Channels",
    "type": 4,
    "parent_id": null,
    "…": "…"
  },
  {
    "id": "<CHANNEL_ID>",
    "name": "general",
    "type": 0,
    "parent_id": "<CATEGORY_ID>",
    "…": "…"
  },
  "…"
]
```

配列の先頭 2 件を抜粋した。各要素の `id`/`parent_id` は ID を `<...>` のプレースホルダに置き換えた (値は伏せた)。省略した `…` の位置には `position`/`guild_id` 等のフィールドや後続の要素が入る。カテゴリ (`type` 4) の `parent_id` は `null` で、その下のチャンネルはカテゴリの `id` を `parent_id` に持つ。

## チャンネル情報

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord channel --channel <CHANNEL_ID> \
| jq '{id, name, type, topic, parent_id, nsfw}'
```

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/channels/${CHANNEL_ID}" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}" | jq '{id, name, type, topic, parent_id, nsfw}'` (`CHANNEL_ID` は環境変数 `DISCORD_CHANNEL_ID` の値)

```json
{
  "id": "<CHANNEL_ID>",
  "name": "dev",
  "type": 0,
  "topic": null,
  "parent_id": "<CATEGORY_ID>",
  "nsfw": false
}
```

`id`/`parent_id` はプレースホルダに置き換えた (値は伏せた)。`jq` の絞り込み後の出力で、素の応答はこれ以外のフィールドも持つ。

## メッセージ送信

本文はシェルの引用符に埋めず、ファイルに書いて `--content-file` で渡す。改行・引用符・日本語混じりの本文をコマンドラインに直接書くと、シェルの引用で本文がおかしくなる。CLI が本文を JSON に載せるので、`jq -Rs` による自前のエンコードは要らない。

本文ファイルのパスは絶対パスをリテラルで決めて使う (例: `/tmp/discord-message.txt`)。シェル変数には入れない。ファイルへの書き込みと送信コマンドの実行が別々のツール呼び出しに分かれると、シェル変数は保持されない。

ファイルを heredoc で書くときは区切りを `<<'EOF'` と引用符で囲み、本文中の `$`・バッククォートを展開させない。CLI はファイルの中身を加工せずに送る (末尾の改行も含む)。末尾の改行が要らなければ `printf '%s'` で書く。

```sh
# /tmp/discord-message.txt は例。実際に書き込んだ絶対パスに置き換える
npx --no --prefix "<scripts の絶対パス>" -- discord send --channel <CHANNEL_ID> --content-file /tmp/discord-message.txt
```

- 本文の指定は `'--content=<text>'` か `--content-file <絶対パス>` のどちらか一方。両方指定するとエラー。
  - `--content-file -` は標準入力から読む。
  - 短い 1 行なら `'--content=<text>'` でもよいが、それ以外はファイルか標準入力で渡す。
- 自由文のオプション (`--content`・`--name`・`--query`・`--emoji`) は `'--opt=value'` の形でシングルクォートで囲んで書く。理由: シェルは `$`・バッククォート・`"` を展開する。
  - シングルクォートを含む本文は `--content-file` か標準入力で渡す。
  - 値が `-` で始まる (例: 箇条書きの `- item`) と、`--content "- item"` では次のオプションと解釈されて失敗する。`=` で繋ぐとそのまま値になる (実機で確認、2026-12-03)。
- 本文ファイルを読めない場合 (存在しない・相対パス) は、何も送らずに exit 1 で止まる。空の本文が送られることはない。
- 出力は作成したメッセージの配列 (分割しなければ要素 1 つ)。`jq '.[] | {id, channel_id}'` で ID を取る。
- 返信にする場合は `--reply-to <MESSAGE_ID>` を付ける (`message_reference` になる)。分割したときは先頭のチャンクだけが返信になる。
- 特定ユーザへのメンションは本文に `<@USER_ID>` を埋める。そのままでよい。
- 書き込み系なので、`DISCORD_ALLOWED_GUILD_IDS` が設定されていれば、送り先チャンネルのギルドが許可一覧に無いとき何も送らずに exit 1 になる。
- `content` は最大 2000 文字。
  - メッセージの公式ドキュメントは `"up to 2000 characters"` とのみ記載し、数え方の単位 (Unicode コードポイント・UTF-16 コード単位等) を明記していない。
  - CLI はコードポイント数で数える。非 BMP の絵文字を多用する本文では Discord 側のカウントと乖離する可能性がある。
  - 超える場合は CLI が分割して送る (次項)。

### 2000 文字超の分割

2000 文字を超える本文は、CLI がコードポイント単位で 2000 文字ごとに分割し、1 件ずつ直列に送る。応答を待ってから次を送るので、到着順は保たれる。レート制限 (429) の待機と再送も CLI が行うので、チャンクの欠落は起きない。ただし 429 以外の失敗 (権限不足等) が途中のチャンクで起きたときは、そこで exit 1 になり、それ以前のチャンクは送信済みのまま残る。

- 途中のチャンクで失敗しても、送信済みチャンクの作成メッセージの配列は標準出力へ出る (エラーは標準エラー出力、exit 1)。
  - exit 1 のときは再送の前に標準出力を確認する。配列が空でなければ、そこに載ったチャンクは送信済みなので、全文を再送すると重複する。残りのチャンクだけを送るか、`messages` で状態を確かめてから判断する。
  - `send` を `| jq` に繋ぐとパイプラインの終了コードが jq のものになり失敗を見落とすので、`send` は単独で実行するか `set -o pipefail` を付ける。
- 分割位置は文字数で機械的に決まるため、文・単語のほか、コードフェンス・メンション・URL の途中でも切れることがある。
  - 避けるには、見出しや段落の境目で本文を 2000 文字以内のファイルに分け、ファイルごとに `send` を実行する。本文にコードフェンスを含むなら、既定でこの方法を取る。
  - 返信にするなら `--reply-to` は最初の `send` にだけ付ける。
- 添付 (`--file`) と返信 (`--reply-to`) は先頭のチャンクにだけ付く。

### 添付ファイル付きの送信

`--file <絶対パス>` を付ける。複数のファイルは `--file` を繰り返す。ファイル名は絶対パスの basename になる。

```sh
# /tmp/small.png・/tmp/doc.pdf は例。実際の絶対パスに置き換える
npx --no --prefix "<scripts の絶対パス>" -- discord send --channel <CHANNEL_ID> --content-file /tmp/discord-message.txt --file /tmp/small.png --file /tmp/doc.pdf \
| jq '.[] | {id, channel_id, attachments: [.attachments[] | {filename, content_type, size}]}'
```

- 本文を省いて `--file` だけでも送れる (ファイルだけの投稿)。本文も `--file` も無いときはエラー。
- `--file` は絶対パス以外を受け付けない。読み込むパスの制限は設けていない (指定したファイルがそのまま Discord へ送られる)。
- 送るときは CLI (`@discordjs/rest`) が `multipart/form-data` を組み立てる。ファイルは `files[0]`、`files[1]` … のパートで、本文は `payload_json` のパートで送られる (同ライブラリの実装で確認)。`attachments` 配列は付けない。

#### 公式ドキュメントの仕様

出典: <https://discord.com/developers/docs/reference> の「Uploading Files」と <https://discord.com/developers/docs/resources/message> の Create Message (公式リポジトリ discord/discord-api-docs の main の `developers/reference.mdx`・`developers/resources/message.mdx`、2026-11-30 時点で確認)。

- ファイルを送るエンドポイントは `multipart/form-data` を使う。ファイル以外の引数は個別のフォーム項目で送るか、`payload_json` というフォーム項目に JSON でまとめて送る。
- ファイルは `files[n]` (`files[0]`、`files[1]` …) という名前のパートで送る。各パートは `Content-Disposition` に `filename` と、重複しない `name` を持つ必要がある。
- `payload_json` の `attachments` 配列は任意である。要素の `id` を `files[n]` の `n` に合わせると、`filename` や `description` (代替テキスト、最大 1024 文字) を指定できる。
- ファイルサイズの上限は 1 ファイルごとに掛かり、既定は 20 MiB。サーバのブースト等で上がる。メッセージ送信のリクエスト全体の上限は 25 MiB。
- 1 メッセージあたりの添付数の上限は、上記のページでは確認できなかった。
- `content`・`embeds`・`files[n]` 等のうち少なくとも 1 つが要る。ファイルだけの投稿もできる。

#### 実機での確認

API v10・bot トークンで確認した (2026-12-01)。確認は CLI に切り替える前の curl (`payload_json` と `files[n]` を `multipart/form-data` で送る形) で行った。CLI も同じ形で送る。

- その形で送れた。`attachments` 配列を付けなくても、ファイルは添付として付いた。
- 応答の `content_type` は、Discord がファイル名の拡張子から決めていた。`.txt` は `text/plain; charset=utf-8`、`.tiff` は `image/tiff` になった。中身がテキストの `fake.png` は `image/png` になった (中身は検査されない)。

実レスポンス例 (取得日: 2026-12-01)。取得コマンド: `curl -sS -X POST "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}" -F 'payload_json=</tmp/discord-body.json;type=application/json' -F 'files[0]=@/tmp/small.png' -F 'files[1]=@/tmp/doc.pdf'` の応答を、jq で `'{id, channel_id, content, attachments}'` 相当に絞ったもの。

```json
{
  "id": "<MESSAGE_ID>",
  "channel_id": "<CHANNEL_ID>",
  "content": "skill sample 2026-12-01 attachment (will be deleted)",
  "attachments": [
    {
      "id": "<ATTACHMENT_ID>",
      "filename": "small.png",
      "size": 5163,
      "content_type": "image/png",
      "url": "https://cdn.discordapp.com/attachments/<CHANNEL_ID>/<ATTACHMENT_ID>/small.png?<署名付きクエリ>",
      "width": 400,
      "height": 200,
      "…": "…"
    },
    {
      "id": "<ATTACHMENT_ID>",
      "filename": "doc.pdf",
      "size": 390,
      "content_type": "application/pdf",
      "url": "https://cdn.discordapp.com/attachments/<CHANNEL_ID>/<ATTACHMENT_ID>/doc.pdf?<署名付きクエリ>",
      "width": null,
      "height": null,
      "…": "…"
    }
  ]
}
```

各 ID と `url` の署名付きクエリはプレースホルダに置き換えた (値は伏せた)。`attachments` の各要素で省略した `…` の位置には、`proxy_url`・`placeholder`・`placeholder_version`・`content_scan_version` が入る。画像以外の添付 (`doc.pdf`) は `width`/`height` が `null` になる。

## メッセージ取得 (履歴)

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord messages --channel <CHANNEL_ID> --limit 50 \
| jq -r '.[] | {id, author: .author.username, content, ts: .timestamp}'
```

- `--limit` は 1〜100 (既定 50)。新しい順に返る。
- ページングは `--before`・`--after`・`--around` にメッセージ ID を渡す (同時に指定できるのは 1 つ)。さらに過去をたどるなら最古のメッセージ ID を `--before` に渡して再取得する。

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages?limit=2" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"` (`CHANNEL_ID` は環境変数 `DISCORD_CHANNEL_ID` の値。`limit=2` に絞った)

```json
[
  {
    "type": 0,
    "content": "<redacted>",
    "timestamp": "2026-09-16T01:00:15.387000+00:00",
    "id": "<MESSAGE_ID_1>",
    "channel_id": "<CHANNEL_ID>",
    "author": {
      "id": "<USER_ID>",
      "username": "<redacted>",
      "…": "…"
    },
    "…": "…"
  },
  {
    "type": 0,
    "content": "<redacted>",
    "timestamp": "2026-09-15T10:08:33.164000+00:00",
    "id": "<MESSAGE_ID_2>",
    "channel_id": "<CHANNEL_ID>",
    "author": {
      "id": "<USER_ID>",
      "username": "<redacted>",
      "…": "…"
    },
    "…": "…"
  }
]
```

応答は配列で、`timestamp` の降順 (新しい順) に並んでいる。`content` は文字列。`content`・`author.username`・各 ID はプレースホルダに置き換えた (値は伏せた)。`author` の内側と、`attachments`/`embeds`/`mentions` 等のトップレベルの他フィールドを省略した (`…`)。`timestamp` は実際の値。

## メッセージ検索 (履歴の取得 + フィルタ)

bot トークンで叩けるメッセージ検索 API は無い (検索はユーザトークンと GUI 限定)。履歴を取得して jq でフィルタする。

```sh
# 本文に特定語を含むメッセージ
npx --no --prefix "<scripts の絶対パス>" -- discord messages --channel <CHANNEL_ID> --limit 100 \
| jq -r --arg q '検索語' '.[] | select(.content | ascii_downcase | contains($q | ascii_downcase)) | {id, author: .author.username, content}'

# 特定ユーザの発言
npx --no --prefix "<scripts の絶対パス>" -- discord messages --channel <CHANNEL_ID> --limit 100 \
| jq -r --arg uid 'USER_ID' '.[] | select(.author.id == $uid) | {id, content}'
```

- 1 回で取れるのは直近 100 件まで。マッチが見つからない場合でも、それより古いメッセージにある可能性がある。`before` で遡って追加取得する。
- `contains` は部分一致。検索語 `bot` は `Bottom` のような語にもマッチする。
- 語単位で絞るなら正規表現で語境界を指定する。例: `select(.content | test("\\bbot\\b"; "i"))`。
  - 語境界は `\\b` とエスケープして書く。理由: jq 文字列内である。
- 大量に遡るとレート制限に当たる。必要な範囲に絞る。
- 検索用の `jq` は上の「メッセージ取得 (履歴)」と同じ応答配列に `select` をかけるだけなので、応答の形はそちらのサンプルを参照。

## 単一メッセージ取得

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord message --channel <CHANNEL_ID> --message <MESSAGE_ID> \
| jq '{id, author: .author, content, timestamp, edited_timestamp, attachments, reactions}'
```

### 添付の読み方

- `attachments` は配列で、要素は `filename`・`content_type`・`size`・`url`・`width`/`height` を持つ。`size` はバイト数で、`width`/`height` は画像以外では `null` になる。応答の形は「添付ファイル付きの送信」の実レスポンス例を参照。
- 添付の一覧だけを見る jq の例: `.attachments[] | {filename, content_type, size, url}`。
- `url` は署名付きのクエリを含み、認証ヘッダなしでダウンロードできる。bot トークンを使わない取得なので、CLI を介さず `curl` で取る: `curl -sS -o <保存先の絶対パス> "<url>"`。
  - 2026-12-01 に実機で、取得直後の `url` をこの形でダウンロードできた。状態コードは `200` で、ダウンロードしたファイルのサイズは `size` と一致した。
  - 署名の有効期限の長さは確認していない。

## リアクション付与

```sh
# Unicode 絵文字はそのまま渡す。カスタム絵文字は name:id
npx --no --prefix "<scripts の絶対パス>" -- discord react --channel <CHANNEL_ID> --message <MESSAGE_ID> '--emoji=👍'
```

- 末尾の `@me` は bot 自身のリアクションを表す。CLI が URL エンコードして送るので、`--emoji` には生の絵文字を渡す。
- カスタム絵文字は `name:id` 形式 (例: `partyparrot:123456789012345678`)。
- 成功時は `204 No Content` (body 無し)。何も出力せず exit 0 で終わる。失敗は標準エラー出力と exit 1。

## 自分の投稿かの判定

「自分の投稿の編集」「自分の投稿の削除」の前提となる判定。

- API のルール: `content` の編集は元の投稿者本人にのみ許可される。Manage Messages 権限を持っていても、他者の投稿の `content` は編集できない。
- API のルール: 削除はギルドチャンネルであれば Manage Messages 権限で他者の投稿も削除できる。
- この skill のポリシー: 編集・削除のどちらも bot 自身の投稿のみを対象とし、Manage Messages 権限を使って他者の投稿を操作することはしない。

CLI の `edit`・`delete` は実行のたびに bot 自身の ID (`GET /users/@me` の `.id`) と対象メッセージの `.author.id` を比較し、一致しなければ編集も削除もせずに exit 1 で止まる。呼び出し側が事前に判定する必要は無い。

- 止まった場合は、対象が bot 自身の投稿ではない旨をユーザに報告する。Manage Messages 権限を持っていても、それを使って他者の投稿の編集・削除へフォールバックしない。
- bot 自身の ID を知りたいときは `me` を使う。

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord me
```

実レスポンス例 (取得日: 2026-09-08)。取得コマンド: `curl -sS 'https://discord.com/api/v10/users/@me' -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"`

```json
{
  "id": "552110764694175775",
  "username": "loms-bot",
  "avatar": "2d6a273a63a75c688515cd2baeed6c57",
  "discriminator": "8375",
  "public_flags": 0,
  "flags": 0,
  "bot": true,
  "banner": null,
  "accent_color": null,
  "global_name": null,
  "avatar_decoration_data": null,
  "collectibles": null,
  "display_name_styles": null,
  "vad_colors": null,
  "banner_color": null,
  "clan": null,
  "primary_guild": null,
  "mfa_enabled": false,
  "locale": "en-US",
  "premium_type": 0,
  "email": null,
  "verified": true,
  "bio": ""
}
```

## 自分の投稿の編集

```sh
# /tmp/discord-edit.txt は例。実際に書き込んだ絶対パスに置き換える
npx --no --prefix "<scripts の絶対パス>" -- discord edit --channel <CHANNEL_ID> --message <MESSAGE_ID> --content-file /tmp/discord-edit.txt \
| jq '{id, content, edited_timestamp}'
```

- `<MESSAGE_ID>` が分からないときは「自分の投稿かの判定」の手順で特定する (`me` の `id` と `messages` の `author.id` を突き合わせ、一致する先頭が最新の自分の投稿)。例: `messages --channel <CHANNEL_ID> --limit 50 | jq -r --arg uid '<me の id>' '[.[] | select(.author.id == $uid)][0].id'`。取得した範囲で見つからなければ `--before` で遡るか、推測せずユーザに確認する。
- `content` は全体置換であり、既存の本文への追記・部分置換はできない。新しい本文は既存の内容を踏まえて全文を組み立てる。
- 新しい本文が 2000 文字を超える場合、CLI は編集せずに exit 1 で止まる。編集ではなく `send` で新規メッセージとして分割送信する。理由: 編集時の `content` の上限は公式ドキュメントで確認できておらず、送信の閾値を上限として扱う。
- 空の本文には編集できない (エラー)。
- 権限は元の投稿者本人であること (「自分の投稿かの判定」を参照)。他者の投稿は編集できない。
- 添付を持つ投稿を編集した場合の挙動を実機で確認した (2026-12-01、CLI に切り替える前の curl による確認)。この CLI は `content` だけを `PATCH` するので、添付に触れない。
  - `{"content": "..."}` だけを `PATCH` すると、添付は 2 件とも残った。
  - `{"attachments": [{"id": "<残す添付の ID>"}]}` を `PATCH` すると、列挙した添付だけが残り、ほかは外れた (この操作は CLI に無い)。
- 公式ドキュメントによると、API v10 では `attachments` を渡す場合、編集後に残したい添付をすべて列挙する必要がある (残すものと新しく足すものの両方)。出典: <https://discord.com/developers/docs/reference> の「Editing Message Attachments」と <https://discord.com/developers/docs/resources/message> の Edit Message。

実レスポンス例 (取得日: 2026-09-08)。取得コマンド: `jq -Rs '{content: .}' /tmp/discord-edit.txt > /tmp/discord-edit-body.json && curl -sS -X PATCH "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages/${MESSAGE_ID}" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}" -H 'Content-Type: application/json' --data @/tmp/discord-edit-body.json`

```json
{
  "type": 0,
  "content": "skill sample 2026-09-08 edited (will be deleted)",
  "mentions": [],
  "mention_roles": [],
  "attachments": [],
  "embeds": [],
  "timestamp": "2026-09-08T12:51:51.825000+00:00",
  "edited_timestamp": "2026-09-08T12:52:06.466928+00:00",
  "flags": 0,
  "components": [],
  "id": "1546865656253779988",
  "channel_id": "1485537910043312289",
  "author": {
    "id": "552110764694175775",
    "username": "loms-bot",
    "bot": true,
    "…": "…"
  },
  "pinned": false,
  "mention_everyone": false,
  "tts": false
}
```

トップレベルのフィールドはすべて実際の応答通り。`author` の内側のフィールドだけを省略した (残りは「自分の投稿かの判定」節のサンプルと同じ形)。

編集前は `edited_timestamp` が `null`、編集後は編集時刻の ISO 8601 文字列になる。`content` は指定した新しい本文にそのまま置き換わっている。

## 自分の投稿の削除

削除は取り消せない。CLI が自分の投稿かを確認してから実行する。

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord delete --channel <CHANNEL_ID> --message <MESSAGE_ID>
```

- 成功時は `204 No Content` (body 無し)。何も出力せず exit 0 で終わる。
- 権限は元の投稿者本人であること (「自分の投稿かの判定」を参照)。他者の投稿をギルドチャンネルで削除するには Manage Messages 権限が要るが、この skill は自分の投稿の削除のみを対象とする。
- 削除後に同じ `message_id` を取得すると `404 Not Found` (`code` 10008) になる。

実レスポンス例 (取得日: 2026-09-08)。取得コマンド: `curl -sS -X DELETE -o /dev/null -w '%{http_code}\n' "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages/${MESSAGE_ID}" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"`

```text
204
```

削除後に同じメッセージを `GET` した応答 (取得日: 2026-09-08)。取得コマンド: `curl -sS "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages/${MESSAGE_ID}" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"`

```json
{
  "message": "Unknown Message",
  "code": 10008
}
```

## ピン止め・解除

対象メッセージは自分の投稿に限らない。`PIN_MESSAGES` 権限があれば他者の投稿もピン止め・解除できる。

```sh
# ピン止め
npx --no --prefix "<scripts の絶対パス>" -- discord pin --channel <CHANNEL_ID> --message <MESSAGE_ID>

# 解除
npx --no --prefix "<scripts の絶対パス>" -- discord unpin --channel <CHANNEL_ID> --message <MESSAGE_ID>
```

- 成功時はどちらも `204 No Content` (body 無し)。何も出力せず exit 0 で終わる。
- 権限は `PIN_MESSAGES`。ピン止めができない場合、bot の招待・ロールに `PIN_MESSAGES` が付与されているかを確認する。
  - 以前は Manage Messages 権限がピン止めも兼ねていたが、2026-01-12 に後方互換が終了し、以降は Manage Messages だけを持つ招待では `403` になる。出典: Discord API change-log (https://github.com/discord/discord-api-docs/blob/main/developers/change-log.mdx) の Pin Permission Split。

実レスポンス例 (取得日: 2026-09-08)。取得コマンド: `curl -sS -X PUT -o /dev/null -w '%{http_code}\n' "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages/pins/${MESSAGE_ID}" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"`

```text
204
```

解除も同じ形で `204` が返る (取得日: 2026-09-08、コマンドはメソッドを `DELETE` に変えたのみ)。

## ピン一覧

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord pins --channel <CHANNEL_ID> --limit 50 \
| jq -r '.items[] | {message_id: .message.id, pinned_at, author: .message.author.username, content: .message.content}'
```

- 応答は配列ではなく `{"items": [...], "has_more": bool}` のオブジェクト。各要素は `pinned_at` と `message` を持つ。`pinned_at` はピン止め日時、`message` はメッセージオブジェクト全体である。
- `--limit` は 1〜50。
- `has_more` が `true` なら未取得のピンが残っている。続きは取得済み要素の `pinned_at` のうち最も古い値を `--before` に渡して取得する (`--before` は ISO 8601 タイムスタンプ)。
- 権限は View Channel。Read Message History が無いと、ピンが 1 件も返らない (エラーではなく空の一覧になる)。

実レスポンス例 (取得日: 2026-09-08)。取得コマンド: `curl -sS "https://discord.com/api/v10/channels/${CHANNEL_ID}/messages/pins?limit=50" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"`

```json
{
  "items": [
    {
      "pinned_at": "2026-09-08T12:52:12.560000+00:00",
      "message": {
        "id": "1546865656253779988",
        "channel_id": "1485537910043312289",
        "content": "skill sample 2026-09-08 edited (will be deleted)",
        "author": {
          "id": "552110764694175775",
          "username": "loms-bot",
          "bot": true,
          "…": "…"
        },
        "pinned": true,
        "…": "…"
      }
    }
  ],
  "has_more": false
}
```

`message` の実体は「単一メッセージ取得」で見た応答と同じ形のメッセージオブジェクト (`author` の内側と、`mentions`/`embeds`/`timestamp` 等のトップレベルの他フィールドを省略した抜粋)。この時点でチャンネル内のピンはこの 1 件のみだったため、他者のピン止めメッセージは含まれていない。

## スレッド作成 (チャンネル直下)

開始メッセージを持たない新規スレッドを作る。

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord thread-create --channel <CHANNEL_ID> '--name=スレッド名' --auto-archive 1440 \
| jq '{id, name, parent_id}'
```

- `--name` は必須 (1〜100 文字)。ユーザの依頼から名前が決まらない場合は推測で発明せず、ユーザに確認する (後から名前変更できる旨を添えてよい)。
- `--type` は `public` (既定) か `private`。API の `type` では `public` が `11`、`private` が `12` に当たる。
- `--auto-archive` は分単位で `60`/`1440`/`4320`/`10080` のいずれか。省略すると Discord の既定になる (公式ドキュメントの既定は 1440 = 24 時間)。
- 作成権限は Create Public Threads (プライベートは Create Private Threads)。
- スレッドにメッセージを送るには、返った `id` を `--channel` として `send` を実行する。

## スレッド作成 (メッセージから派生)

既存メッセージを開始点にスレッドを派生させる。Discord UI の「メッセージからスレッドを作成」と同等で、対象メッセージが起点として残る。

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord thread-create --channel <CHANNEL_ID> --message <MESSAGE_ID> '--name=派生スレッド名' --auto-archive 1440 \
| jq '{id, name, parent_id}'
```

- `--message` を付けたときは `--type` を無視する (親メッセージのチャンネル種別から決まる)。
- 返るスレッドの `id` は起点メッセージの `id` と同じになる (派生スレッドは起点メッセージの snowflake を引き継ぐ)。ID の取り違えではない。
- 既にスレッドが付いているメッセージへ再度実行するとエラーになる。

## 既存スレッドの ID 解決

作成時の応答が無い (別のセッションで作られた等) 既存スレッドを名前から引く。

### アクティブなスレッド

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord threads-active --guild <GUILD_ID> \
| jq -r '.threads[] | select(.name == "対象のスレッド名") | {id, name, parent_id}'
```

- 応答は配列ではなく `{"threads": [...], "members": [...]}` のオブジェクト。スレッド本体は `threads` フィールドの配列に入っている。`jq '.[]'` のように配列として扱うと、目的のスレッドを取り出せない。
- `members` は各スレッドに対応する thread member オブジェクトの配列。
- ギルド内の全アクティブスレッド (公開・非公開とも) を `id` の降順で返す。アーカイブ済みスレッドはここに含まれない。

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/guilds/${GUILD_ID}/threads/active" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"` (`GUILD_ID` は環境変数 `DISCORD_GUILD_ID` の値)

```json
{
  "threads": [
    {
      "id": "<THREAD_ID>",
      "type": 11,
      "name": "<redacted>",
      "parent_id": "<CHANNEL_ID>",
      "guild_id": "<GUILD_ID>",
      "owner_id": "<USER_ID>",
      "thread_metadata": {
        "archived": false,
        "auto_archive_duration": 1440,
        "locked": false,
        "archive_timestamp": "2026-09-27T06:50:00.652000+00:00",
        "…": "…"
      },
      "…": "…"
    },
    "…"
  ],
  "members": [
    {
      "id": "<THREAD_ID>",
      "user_id": "<USER_ID>",
      "join_timestamp": "2026-09-27T06:50:00.673000+00:00",
      "flags": 1,
      "muted": false,
      "mute_config": null
    },
    "…"
  ]
}
```

`threads` の先頭 1 件と `members` の先頭 1 件を抜粋した (実際は各 3 件)。`name` はプレースホルダに置き換え、各 ID も伏せた。`threads[].…` の位置には `message_count`/`member_count`/`last_message_id` 等が入る。`thread_metadata` の `…` にはこのサンプルで省略した他のキーが入りうる。`members[].id` は対応するスレッドの `id` と同じ値。

### アーカイブ済みのスレッド

アーカイブ済みのスレッドはギルド単位ではなくチャンネル単位で取得する。

```sh
# 公開アーカイブスレッド (Read Message History 権限が要る)
npx --no --prefix "<scripts の絶対パス>" -- discord threads-archived --channel <CHANNEL_ID> \
| jq -r '.threads[] | select(.name == "対象のスレッド名") | {id, name}'

# 非公開アーカイブスレッド (Read Message History と Manage Threads の両方の権限が要る)
npx --no --prefix "<scripts の絶対パス>" -- discord threads-archived --channel <CHANNEL_ID> --private \
| jq -r '.threads[] | select(.name == "対象のスレッド名") | {id, name}'
```

- こちらも応答は `{"threads": [...], "members": [...], "has_more": ...}` のオブジェクト。`has_more` が `true` なら未取得の古いスレッドが残っている。
- ページングの `--before` はここでは ISO 8601 タイムスタンプで、「このタイムスタンプより前にアーカイブされたスレッド」を返す。snowflake をそのまま渡さない。理由:「メッセージ取得 (履歴)」の `--before` (メッセージ ID の snowflake) とは型が違う。
- スレッドは `archive_timestamp` の降順で返る (公式ドキュメントの List Public Archived Threads による。https://docs.discord.com/developers/resources/channel 、2026-12-03 参照)。続きは取得済みの `threads[].thread_metadata.archive_timestamp` のうち最も古い値を `--before` に渡して取得する。一致と続きの要否は `jq '{has_more, hits: [.threads[] | select(.name == "対象のスレッド名") | {id, name}], oldest: ([.threads[].thread_metadata.archive_timestamp] | min)}'` で 1 度に見られる。
- 公式ドキュメントは「Archived threads are generally immutable」と書く (同ページの Threads の節)。アーカイブ済みのスレッドに対する名前変更・ピン止めが通るかは実測していない。
  - 失敗したら、アーカイブ解除が要るかをユーザに確認する。CLI はアーカイブ状態 (`archived`) を変更する手段を持たない。
- 名前が一致するスレッドが複数見つかった場合、どれが対象か推測せずユーザに確認する。

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/channels/${CHANNEL_ID}/threads/archived/public" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"` (`CHANNEL_ID` は環境変数 `DISCORD_CHANNEL_ID` の値)

```json
{
  "threads": [
    {
      "id": "<THREAD_ID>",
      "type": 11,
      "name": "<redacted>",
      "parent_id": "<CHANNEL_ID>",
      "thread_metadata": {
        "archived": true,
        "…": "…"
      },
      "…": "…"
    }
  ],
  "members": [],
  "has_more": false
}
```

`threads` は 1 件のみ返ったので全件を載せ、各要素の内側を省略した (`…`)。`name` と各 ID はプレースホルダに置き換えた。この取得では `members` は空配列だった。非公開アーカイブ (`/threads/archived/private`) は権限条件が異なるため取得していない。

## スレッド名の変更

スレッドはチャンネルの一種なので、`thread-rename` はスレッドの `id` を渡して `PATCH /channels/{thread_id}` を実行する。`<THREAD_ID>` はスレッド作成時に返った `id`。メッセージ派生スレッドなら `<THREAD_ID>` = 起点メッセージの `id` になる (作成応答の `id` で確認できる)。作成応答が無い既存スレッドの `id` は「既存スレッドの ID 解決」で引く。

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord thread-rename --thread <THREAD_ID> '--name=新しいスレッド名' \
| jq '{id, name, parent_id}'
```

- `--name` は 1〜100 文字。
- `archived` (アーカイブ)・`locked`・`auto_archive_duration` の変更は CLI に無い。
- 名前変更には対象スレッドへの編集権限が要る。作成者は自分のスレッドを変更でき、他者のスレッドや `locked` の操作には Manage Threads 権限が要る。権限不足は `403` で返る。

## メンバー一覧

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord members --guild <GUILD_ID> --limit 100 \
| jq -r '.[] | {id: .user.id, username: .user.username, global_name: .user.global_name, nick, bot: .user.bot}'
```

- `--limit` は 1〜1000 (既定 1)。多人数のサーバでは `--after` に最後のユーザ ID を渡してページングする。
- Server Members Intent が無いと `403` になる (前提条件を参照)。

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/guilds/${GUILD_ID}/members?limit=2" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"` (`GUILD_ID` は環境変数 `DISCORD_GUILD_ID` の値。`limit=2` に絞った)

```json
[
  {
    "user": {
      "id": "<USER_ID_1>",
      "username": "<redacted>",
      "global_name": "<redacted>",
      "avatar": "<redacted>",
      "…": "…"
    },
    "nick": null,
    "roles": ["<ROLE_ID>"],
    "joined_at": "<redacted>",
    "…": "…"
  },
  {
    "user": {
      "id": "<USER_ID_2>",
      "username": "<redacted>",
      "global_name": null,
      "avatar": "<redacted>",
      "bot": true,
      "…": "…"
    },
    "nick": null,
    "roles": ["<ROLE_ID>", "<ROLE_ID>"],
    "joined_at": "<redacted>",
    "…": "…"
  }
]
```

応答は配列で、各要素に `user` オブジェクトと `nick`/`roles`/`joined_at` 等のメンバー固有のフィールドが入る。`username`/`global_name`/`avatar`/`joined_at` と各 ID はプレースホルダに置き換えた (値は伏せた)。`global_name` は未設定なら `null`、`nick` も未設定なら `null`。`user.bot` は bot のときだけ存在し、人間のユーザでは `bot` キー自体が無い (上の 1 件目)。`jq` の `.user.bot` は人間では `null` になる。

## メンバー検索

```sh
npx --no --prefix "<scripts の絶対パス>" -- discord members-search --guild <GUILD_ID> '--query=loms' --limit 10 \
| jq -r '.[] | {id: .user.id, username: .user.username, global_name: .user.global_name, nick}'
```

- `--query` はユーザ名・ニックネーム・表示名 (`global_name`) のいずれかへの前方一致。ユーザ名が前方一致しなくても、ニックネームや表示名が前方一致すればヒットする。`--limit` は 1〜1000 (既定 1)。
- 出力の表示名はニックネーム `nick`、アカウント表示名 `global_name`、ユーザ名 `username` の順で解決する。先にあるものを優先する。
- こちらは Server Members Intent 無しでも通る。

実レスポンス例 (取得日: 2026-10-12)。取得コマンド: `curl -sS "https://discord.com/api/v10/guilds/${GUILD_ID}/members/search?query=loms&limit=2" -H "Authorization: Bot ${DISCORD_BOT_TOKEN}"` (`GUILD_ID` は環境変数 `DISCORD_GUILD_ID` の値。`limit=2` に絞った)

応答の形は「メンバー一覧」と同じ配列で、要素は同じ構造のメンバーオブジェクト (`user`/`nick`/`roles`/`joined_at` 等)。この実行では 2 件返り、うち 1 件は `global_name` が文字列、もう 1 件は `null` だった。個人情報を含むため、検索の応答そのものは載せず、構造は「メンバー一覧」のサンプルを参照。

## レート制限

CLI が自動で待つ。`@discordjs/rest` がリクエストの前にバケットごとの残り回数を見て待ち、`429` を受けたら待機時間だけ待って再送する。呼び出し側で `sleep` や再試行を組む必要は無い。

- 制限超過は `429 Too Many Requests`。応答 body は `{"message": "You are being rate limited.", "retry_after": 0.75, "global": false}`。`retry_after` は秒。
- `429` は全メソッドで自動的に待って再送する。
- `5xx` と通信のタイムアウトの再試行 (最大 3 回、`@discordjs/rest` の `retries` の既定値) は、GET だけに効く。
- 書き込み (POST・PATCH・PUT・DELETE) は再試行せず、失敗としてそのまま報告する (exit 1)。理由: 再送するとメッセージが重複しうる。
  - 書き込みが失敗したら、再実行の前に `messages` などで状態を確かめる。
- 添付付きの `send` はタイムアウトを 120 秒にする (それ以外は 15 秒)。
- 待機中は CLI の実行が長引く。多数のリクエストを連続で投げない。大量に遡る履歴取得は必要な範囲に絞る。

## 異常系 (401/403/404/5xx)

失敗すると CLI は標準エラー出力にエラーを出して exit 1 になる。トークンやリクエストヘッダは出力に含めない。

- Discord が返したエラー (`DiscordAPIError`) は、1 行の JSON `{"status": ..., "code": ..., "message": ..., "method": ..., "url": ...}` で出る。`status` は HTTP ステータス、`code` は Discord のエラーコード、`message` は Discord のエラーメッセージ。
- 5xx が続いたとき (GET は再試行後、書き込みは 1 回目の失敗で。`HTTPError`) は `{"status": ..., "message": ..., "method": ..., "url": ...}` で出る (`code` は無い)。
- それ以外 (引数の不正・トークン未設定・自分の投稿ではない・許可外ギルド等) は、メッセージの 1 行が出る。

ステータスに応じて次のように扱う。

- 401 Unauthorized: トークンが無効・失効している。前提条件のトークン入手手順に従い、ユーザに再設定を依頼する。再試行しても直らない。
- 403 Forbidden: 権限不足、または bot が対象サーバ/チャンネルにいない (各操作の説明を参照)。再試行しても直らない。
  - ピン止め・解除は `PIN_MESSAGES` 権限が無いと `403` になる。Manage Messages 権限だけでは通らない (経緯は「ピン止め・解除」を参照)。
- 404 Not Found: 指定した `guild_id`/`channel_id`/`message_id` が存在しないか、bot からアクセスできない。ID を疑い、呼び出し側のコンテキストと突き合わせる。推測で別の ID を試さない。
- 429 Too Many Requests: CLI が自動で待つ。「レート制限」を参照。
- 5xx (500/502/503/504): Discord 側の一時的な障害。GET は CLI が 3 回まで再試行した後なので、直らなければユーザに報告する (無限リトライしない)。書き込みは再試行されていないので、再実行の前に `messages` 等で反映済みか確かめる。

実レスポンス例 (401、取得日: 2026-10-12)。取得コマンド: `curl -sS -w '\n%{http_code}\n' 'https://discord.com/api/v10/users/@me' -H "Authorization: Bot invalid-token"` (無効なダミートークンで実行)

```text
{"message": "401: Unauthorized", "code": 0}
401
```

### CLI 固有の出力 (実測)

CLI を実際に実行して得た出力。取得日は 2026-12-03。実行は `scripts` を `--prefix` に指定した `npx --no --prefix "<scripts の絶対パス>" -- discord ...` で、トークンは無効なダミー (`DISCORD_BOT_TOKEN=invalid`) を使った。いずれも標準エラー出力、exit 1。

無効トークン (401)。取得コマンド: `DISCORD_BOT_TOKEN=invalid npx --no --prefix "<scripts の絶対パス>" -- discord me`

```text
{"status":401,"code":0,"message":"401: Unauthorized","method":"GET","url":"https://discord.com/api/v10/users/@me"}
```

トークン未設定。取得コマンド: `env -u DISCORD_BOT_TOKEN npx --no --prefix "<scripts の絶対パス>" -- discord me`

```text
環境変数 DISCORD_BOT_TOKEN が未設定
```

未知のオプション (API は呼ばない)。取得コマンド: `DISCORD_BOT_TOKEN=invalid npx --no --prefix "<scripts の絶対パス>" -- discord send --channel 1 --content=a --replyTo 5`

```text
未知のオプション --replyTo (綴りは --help で確認する)
```

引数の解釈エラー (値の欠落)。取得コマンド: `DISCORD_BOT_TOKEN=invalid npx --no --prefix "<scripts の絶対パス>" -- discord send --channel 1 --content-file`

```text
Optional argument '--content-file' should be 'string'
```

不正な `--before` (API は呼ばない)。取得コマンド: `DISCORD_BOT_TOKEN=invalid npx --no --prefix "<scripts の絶対パス>" -- discord pins --channel 1 --before yesterday`

```text
--before は ISO 8601 の日時 (例 2026-12-03T00:00:00Z) で指定する
```

### 実測していない CLI の出力

実際の bot が要るため実測していない。形は単体テストの期待値による。サンプルとしては載せない。

- 許可外ギルドへの書き込み (`DISCORD_ALLOWED_GUILD_IDS` を設定済み): 標準エラー出力に 1 行が出て exit 1。文言はコード (`scripts/lib/guard.ts`) 上 `チャンネル <id> は DISCORD_ALLOWED_GUILD_IDS に含まれないギルドのため書き込みを拒否した`。
- 他者の投稿への編集・削除: 標準エラー出力に 1 行が出て exit 1。文言はコード上 `メッセージ <id> は bot 自身の投稿ではないため操作を拒否した`。
- `send` の標準出力: 作成したメッセージの配列 (分割送信では要素が複数)。各要素は Discord の応答 body そのもの。
- `send` が途中のチャンクで失敗したとき: 標準出力に送信済みチャンクの作成メッセージの配列、標準エラー出力にエラー 1 行、exit 1。

## 注意

- トークンの扱いは「前提条件」を参照。
- snowflake ID の扱いは「出力の基本形」を参照。
- メッセージ検索 API の不在は「メッセージ検索 (履歴の取得 + フィルタ)」を参照。
- スレッド作成の引数差は「スレッド作成 (チャンネル直下)」と「スレッド作成 (メッセージから派生)」を参照。スレッド名等の必須パラメータがユーザの依頼から決まらない場合は、どちらの作成手順でも推測で発明せずユーザに確認する。最終的な値だけが判明している場合 (例: 変更後の名前だけ指定された) は、その値で最初から作成して後続の変更を省く選択肢を併せて提示する。
- 取得・操作した内容をユーザに示す際は対象のチャンネル・メッセージを明示する。値を捏造しない。
- slash command の実行、ボタンや select の操作、modal の送信 (以下、interaction と呼ぶ) は、この skill では行えない。依頼された場合は、実施できない旨と次の理由を伝える。
  - interaction は、利用者が Discord 上で操作したときに Discord がアプリへ送るものである。出典: <https://discord.com/developers/docs/interactions/receiving-and-responding> の「An Interaction is the message that your application receives when a user uses an application command or a message component.」。
  - 同ページのエンドポイントは受け取った interaction への応答・編集用だけで、interaction を作るものは無い (discord/discord-api-docs の main、2026-11-30 時点で、interactions と components の各ページを確認した範囲)。
  - ボタン付きの投稿の `components` は REST API で読め、ラベルと `custom_id` を取り出せる (実機で確認、2026-12-01)。「単一メッセージ取得」の応答に jq で `.components[].components[] | {type, label, custom_id}` をかける。
