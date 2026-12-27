# CLAUDE.md

自前の Agent Skills を管理するリポジトリ。各 skill を `<name>/SKILL.md` で分割管理し、ここで追加・修正する。

## このリポジトリの役割

- skill の source of truth。skill の編集はこのリポジトリでのみ行う。
- クライアントにはコピーされた実体が入る (vendor 方式)。両者で内容は重複するが、編集点はこのリポジトリに一本化する。

## 構成

- `<name>/SKILL.md` を 1 skill = 1 ディレクトリで配置する。これがこのリポジトリの提供する skill。
- frontmatter は `name` と `description` が必須。`description` が skill の発動トリガになる。「何をするか + いつ発動するか」を具体的に書く。理由: 曖昧だと発動しない。
- `<name>/README.md` は各 skill の人間向け説明で、SKILL.md の frontmatter を情報源にする。SKILL.md とは別に用意し、新設・更新時に追随させる (後述のフロー参照)。
- 実行時の npm 依存を足す skill は、利用側が lockfile から依存を入れる前提で、lockfile (`scripts/bun.lock`) を必ずコミットする。
- `scripts/` に lint task を持つ skill を足したら、そのパスを `.github/workflows/lint.yml` の job `lint-bun` の matrix に足す。`.github/dependabot.yml` にはそのパスを `directory` に持つ bun の update ブロックを 1 つ足す。理由: どちらも対象を直書きしており、足し忘れた skill は lint の CI と依存の更新から外れる。update ブロックを skill ごとに分ける理由: `directories` に複数のパスを並べると、group が全 skill をまたいで 1 つの PR に集約される。
- `<name>/references/` は、必要な場面でだけ読む詳細 (レスポンスの実サンプルや初回セットアップの手順等) を置く。SKILL.md から読む条件を添えて参照する。
- `<name>/evals/` はテストケースと tuning の記録で、次の改訂で同じケースを回し直すためにコミットする。
  - ケースは `claude plugin eval` の形で置く。1 ケースが 1 ディレクトリで、`evals/<case>/` に `case.yaml`・`prompt.md` (依頼文)・`graders/NN-<slug>.md` (合格条件。1 本に 1 項目) を持つ。
  - 依頼を受ける時点のリポジトリの状態が要るケースは、その状態を `evals/<case>/fixture/` に置く。
  - `evals/tuning.md` は empirical-prompt-tuning の記録で、書く内容は「ブラッシュアップ」にある。
  - 実行結果はコミットしない。比較実行の出力 `<name>-workspace/` と、`claude plugin eval` が書く `<name>/evals/results/` は gitignore 済み。理由: 実行結果には API を叩いた出力がそのまま入る。
- `nix/` は nix で skill を取り込むための仕組み (`agent-skills.nix` と同期スクリプト) で、配布する skill ではない。使い方は `docs/nix.md` に書く。利用者はこのリポジトリを `flake = false` の input として持ち、`callPackage` で読む。
- コミットするのは各 skill の `SKILL.md`・`README.md`・`scripts/`・`references/`・`assets/`・`evals/`、`nix/`、`docs/`、`.github/`、`.gitignore`、`CLAUDE.md`。`.claude/skills/`・`coverage/`・`*-workspace/`・`evals/results/` は gitignore 済み。

## skill を追加・修正するフロー

1. skill-creator skill で `<name>/SKILL.md` (frontmatter の `name`/`description` と本文) を執筆する。出力を機械的に確かめられる skill では、テストケース (`<name>/evals/`) を作る。skill あり・なしの比較実行 (`claude plugin eval`) は、その実行環境のサンドボックスの中で skill のコマンドが動く場合に行う。理由: 外部へ通信する skill では、サンドボックスが通信を拒否して skill ありの側もコマンドが動かず、結果が skill の出来を表さない。外部へ通信しない skill で比較が成り立つかは未確認。テストケースを作らない skill の条件は「個人を特定できる値」にある。
2. `<name>/README.md` を同じ内容に合わせて作成・修正する。skill を新設したら必ず用意し、既存 skill の frontmatter や対象範囲を変えたら追随させる。
3. 外部 API やコマンドを叩く skill なら、レスポンスの実サンプルを SKILL.md か `references/` に載せる (後述)。
4. empirical-prompt-tuning skill で仕上げ、記録を `<name>/evals/tuning.md` に残す (後述)。
5. 変更した md に yomiyasu を当て、続けて ja-tech-proofread の fix を当てる (後述)。
6. コミットする (Conventional Commits、日本語、絵文字なし)。

skill の実行方法・CLI 引数・出力・exit code を変える変更は、skill の外の呼び出し元 (cron・スクリプト等) を壊す破壊的変更として扱う。コミットの type に `!` を付け (例: `fix!:`)、移行手順はコミット本文の `BREAKING CHANGE:` フッタに書く。README・SKILL.md には変更前の情報を残さず、現行の状態だけを書く。理由: 外部の呼び出し元は SKILL.md を読まず、変更に気づく手段がコミット履歴しか無い。

## 執筆の規準

- `SKILL.md` は 500 行未満に収める。超えるなら詳細を `references/` へ切り出し、読む条件を添えて参照する。
- 300 行を超える `references/` のファイルは冒頭に目次を置く。
- 本文に出所・検証の経緯・日付 (「実測」「確認済み」「YYYY-MM-DD 時点」等) を書かない。理由: skill を使う側の行動を変えない。
  - 公式ドキュメントと食い違う挙動は、食い違う事実だけを書く。理由: 書かないと、読み手が公式に合わせて直す。
  - 試していない組み合わせは「未確認」と書く。
  - 挙動がツールのバージョンで変わる場合は、そのバージョンを書く。
- 同じ内容を複数の箇所に書かない。1 箇所に置き、他からは参照する。
- skill に同梱するファイルのパスは、`SKILL.md` では `${CLAUDE_SKILL_DIR}` で書く。`references/` 等の同梱ファイルではプレースホルダで書き、何を指すかを `SKILL.md` の 1 箇所に書く。理由: Claude Code が置換するのは `SKILL.md` の本文だけで、同梱ファイルの中は置換されず、シェルの環境変数にもならない。
- Bun で動く skill の CLI を起動するコマンドは、`bun --cwd="<scripts>" <scripts からの相対パス>` の形で書く。文書でもエラー文でも、`--cwd` はスクリプトのパスより前に書く。理由: bun は既定で呼び出し元の cwd にある `bunfig.toml`・`.env`・`tsconfig.json` を読む。`tsconfig.json` の `paths` によっては、CLI の代わりに利用者のプロジェクトのファイルが実行される。スクリプトのパスより後ろに書いた `--cwd` では cwd が切り替わらない。
  - パスを受け取る引数は絶対パスだけを受け付け、相対パスは usage エラーにする。理由: `--cwd` で cwd が `scripts` になり、相対パスが `scripts` 基準で解決される。
  - 相対パスを拒否できないツール (textlint・`bun fmt` 等) を `--cwd` で起動する文書には、対象を絶対パスで渡す指示とその理由を書く。
  - エントリのスクリプトには shebang と実行ビットを付けない。理由: 直接実行すると、呼び出し元の cwd にある `bunfig.toml` の preload が実行され、CLI が動かないまま終了コード 0 で終わる。
  - `bun -e` のスニペットには `--cwd` を付けず、`--config="<scripts>/bunfig.toml"` を付ける。理由: スニペットは呼び出し元の cwd にあるファイルを相対パスで読む。
  - cwd を `scripts` にして実行する開発者向けの例には、`--cwd` を付けなくてよい。
- 指示には理由を添える。MUST 等の強調を並べて理由の代わりにしない。
- `description` には使う場面と使わない場面を具体的に書く。skill-creator の「発動しやすいよう押し気味に書く」指針は採らない。理由: 誤発動を抑えるため。

行数・目次・理由の規準は skill-creator の執筆指針に拠る。

## レスポンスの実サンプル

外部 API やコマンドを叩き、その出力をパースして値を取り出す skill は、代表的なエンドポイント・コマンドについて**実際のレスポンスのサンプルを最低 1 つ**載せる。載せる先は SKILL.md、または SKILL.md から参照する `references/` のファイルとする。キー名の表と散文の説明だけで代用しない。エラー時のレスポンスの形も同様に載せる。出力を人間がそのまま読むだけで機械処理しないものは対象外とする。

- サンプルは実際に叩いて得た実物を使う。記憶や推測から再構成しない。本人を特定できる値は「個人を特定できる値」に従って置き換える。
- 長い場合は後続の処理に必要な構造が読み取れる範囲へ絞り、省略した旨をサンプル内に明記する。エントリの途中で切った場合も同様に明記する。
- サンプルを `references/` に置く場合は、SKILL.md に読む条件 (どのコマンドの出力をパースするときか) とファイル・節の名前を添えて参照を書く。理由: 参照が無いと、エージェントは実サンプルの存在に気づかない。
- 実行できない場合 (認証情報が無い、副作用がある等) は捏造せず、公式ドキュメントの該当箇所を出典 URL 付きで引用する。実物と引用を 1 つの見出しで括らない。

理由: レスポンスの実サンプルが無いと、値の型・ネストの深さ・欠測時の形が確定できず、パースが推測になる。外れてもエラーにならず、誤った値を返す。

## 個人を特定できる値

このリポジトリは公開している。`evals/` と実サンプルにはリポジトリの所有者本人を特定できる値を書かない。

- 対象は次のとおり。
  - 氏名、メールアドレス、アカウントの ID とユーザ名
  - トークン、OAuth client の ID と secret
  - 自宅や勤務先を推測させる地名と座標
  - 健康の測定値
  - 実際の行動の日付と場所
  - ホームディレクトリのパス
- 実サンプルは構造を実物のまま残し、値だけを架空の値に置き換える。置き換えた旨をサンプル内に明記する。理由: 明記が無いと、読み手が架空の値を実際の挙動として読む。
- 依頼文とコマンド例の地点は、公開の有名地点 (富士山山頂等) で書く。
- 本人のアカウントを読む skill のうち、合格条件に実データの値を書かないと確かめられないものには、`evals/` を作らない。
- 第三者が公開しているアカウントの値と、公式ドキュメントの掲載例は、そのまま載せてよい。

## ブラッシュアップ

評価は 2 段で行う。執筆時は、比較実行ができる skill に限り、skill を使った出力の質を比較実行で見る (条件はフローの手順 1)。最後に empirical-prompt-tuning skill で、バイアスを排した subagent に skill を読ませ、指示の不明瞭点が無くなるまで反復する。

empirical-prompt-tuning は `description` と本文が整合しているかと、発動トリガが曖昧でないかを確かめるのに向く。2 段とも、新規作成・大幅改訂のときに行う。

empirical-prompt-tuning のシナリオと要件チェックリストは、`evals/` のケースとその grader を使う。

- ケースは 3 つ以上用意し、うち 1 つは反復に使わない hold-out にする。理由: 反復に使ったケースだけに合わせた修正を、収束の判定のときに見分ける。
- 記録は `<name>/evals/tuning.md` に書き、次の 4 節を持たせる。実行者の出力そのものは載せない。
  - シナリオ: ケースごとの役割 (中央値・エッジ・hold-out) と、`[critical]` に当たる grader の番号。
  - 失敗パターンの一覧: 不明瞭点の型ごとに、名前・例・一般則・出た反復。
  - 反復: 反復ごとの変更と、ケース別の成否・正答率・tool_uses・duration・新規の不明瞭点の数。
  - 収束: 判定の結果。
- 収束しないまま打ち切ったときは、その事実と、直していない不明瞭点を「収束」に書く。理由: 次の改訂をそこから始められる。

## 推敲と検査

日本語の markdown は skill `yomiyasu` で推敲した後、skill `ja-tech-proofread` で推敲する。順序はこの通りに固定する。yomiyasu は文の構造と語の選び方を書き換え、ja-tech-proofread は textlint の表記規則で最終形を揃える。逆順にすると、yomiyasu の書き換えが持ち込んだ表記規則の違反が残る。

yomiyasu の lint スクリプトは Python 製で、実行には `python3` が要る。ja-tech-proofread は機械層 (textlint + `bun fmt`) を含む。既定の fix モードは修正を skill 内で完結させる (著者の判断が要る箇所はその場で確認される)。変更したファイルを列挙して渡す。一括で見たい場合も対象ファイルを列挙する (ディレクトリ走査はしない)。

skill の `scripts/` (TS・設定) を変更したら、そのディレクトリの lint task を通す。lint task は `bun run lint` で実行する。

機械層だけを直接使う場合の起動コマンドは `ja-tech-proofread/scripts/README.md` にある。

rule の有効・無効と options は `ja-tech-proofread/scripts/.textlintrc.json` が定め、各値の理由は `ja-tech-proofread/scripts/README.md` にある。機械層の正本はリポジトリ内の `ja-tech-proofread/scripts`。依存 (textlint、4 preset、proofdict 等) は npm registry から入り、Dependabot が追う。preset のバージョンを上げるときは、rule 名が変わっていないかを確かめるため `ja-tech-proofread/scripts` で `bun test` を通す。

TS を含む skill の `scripts/` は各ディレクトリの設定で自己完結している。各ディレクトリで `bun run lint`/`bun run fix` を実行する。初回はそのディレクトリで `bun ci` を実行して devDependencies を入れる。root に共通の設定・task は無い。

textlint と markdown 記法が衝突しやすい点は次のとおり。

- インラインコード・リンクの前後、全角文字と半角文字の間にスペースを入れる (ja-spacing)。詰めると検出される。
- リストの継続行が `「` などの括弧で始まると jtf-style に引っかかる。1 行にまとめるか、括弧始まりを避ける。

## 注意

- skill 化した内容を元の always-on rule (例: dotfiles の `.claude/rules/`) にも残すと、常時ロードとオンデマンドで二重に効く。冗長なら元 rule を整理すること。
