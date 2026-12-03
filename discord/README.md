# discord

同梱の CLI (`discord` サブコマンド群) で Discord の REST API を叩き、サーバ (ギルド) を操作する skill。`https://discord.com/api/v10` を bot トークンで利用する。

## できること

メッセージの送信・取得・検索ができる。検索は履歴を取得して jq でフィルタする。理由: 検索 API は bot に無い。メッセージには添付ファイルを付けて送れ、2000 文字を超える本文は分割して送る。取得したメッセージの添付ファイルも読める。自分の投稿の編集・削除、メッセージのピン止め・解除、ピン一覧の取得、リアクション付与にも対応する。スレッドの作成・名前変更、チャンネルやメンバーの一覧・検索も扱える。

bot トークンは環境変数 `DISCORD_BOT_TOKEN` から CLI が読む。トークンをコマンドラインに展開しないので、`Bash(npx --no --prefix "<scripts の絶対パス>" -- discord *)` の許可規則で事前許可できる。Agent SDK や `claude -p` から使う場合は、この規則を project の `.claude/settings.json` ではなく user settings (`~/.claude/settings.json`) に置く。理由: SDK と `-p` は workspace trust のダイアログを出さず、信頼していないフォルダでは project の allow 規則が適用されない。環境変数 `DISCORD_ALLOWED_GUILD_IDS` (カンマ区切りのギルド ID) を設定すると、書き込み系の送り先をそのギルドに制限できる。

レート制限 (429) の待機は CLI が自動で行う。5xx・タイムアウトの再試行は読み取り (GET) に限り、書き込みは重複を避けるため再試行しない。

## 対象外

ユーザ DM や OAuth が要る操作と、Gateway (リアルタイム受信) は扱わない。interaction の発行 (slash command の実行、ボタンや select の操作、modal の送信) もできない。interaction は利用者の操作を受けて Discord がアプリへ送るもので、公式ドキュメントを確認した範囲では、interaction を作るエンドポイントは無い。出典と確認した範囲は SKILL.md の「注意」節にある。

## 発動する場面

「Discord にメッセージを送る」「チャンネルの発言を読む」「スレッドを立てる」「スレッド名を変える」「メンバーを検索する」「さっきの投稿を直して」「自分の投稿を消して」「この投稿をピン止めして」「ピンを外して」「画像を付けて送って」などの依頼で発動する。

## 導入

```sh
apm install ansanloms/skills/discord --target claude
```

実行には `scripts/node_modules` が要る。`apm install` はこれを入れないので、利用側の `apm.yml` に `lifecycle:` を足すか (リポジトリ直下の README の「依存を持つ skill」を参照)、`npm ci --omit=dev --prefix "<scripts の絶対パス>"` で入れる。

cron・スクリプトなど skill の外から呼ぶ場合は `npx --no --prefix "<scripts の絶対パス>" -- discord <サブコマンド> ...` を使う。成功は exit code 0 で、応答 body (Discord の JSON) を標準出力に出す。失敗は exit code 1 で、標準エラー出力にエラーを出す。

詳細は [SKILL.md](./SKILL.md) を参照。
