# ja-tech-proofread scripts

ja-tech-proofread skill の機械層を実行する Bun の薄い層。表記・文法の機械判定は textlint、markdown の整形は `bun fmt` が担う。textlint の rule は第三者の 4 preset (ja-technical-writing・ja-spacing・jtf-style・ai-writing) と proofdict を `.textlintrc.json` で直接有効化する。Bun 1.5 以上が必要。

## ファイル構成

- `package.json`: `textlint` と rule パッケージを `dependencies` に固定する。テストと lint 用の型定義は `devDependencies` に置く。`test`・`lint`・`fix` script はこのディレクトリ自身の検査用で、推敲対象には使わない。
- `bun.lock`: 依存の固定。
- `bunfig.toml`: Bun の設定。`telemetry`、`.env` の読み込み、依存の自動インストールを止め、`[install]` で導入の条件を定める。`[lint.rules]` と `[fmt]` はこのディレクトリの検査用で、`[fmt]` は起動方法のとおり `--config` に指定すると推敲対象の整形にも適用される。`[fmt]` は `.oxfmtrc.json` より優先するので、`proseWrap` と `embeddedLanguageFormatting` は `[fmt]` に書かない。
- `.textlintrc.json`: rule の有効・無効と options を定める。理由は下の「rule の設定」にある。
- `textlintrc.test.ts`: `.textlintrc.json` の検査。preset の下に書いた rule 名の実在、4 preset の rule 数と同名の有無、最上位キー、proofdict の `dictURL` を確かめる。
- `tsconfig.json`: `bun check` の設定。対象は `*.ts`。textlint の起動でも `--tsconfig-override` に指定する。
- `.oxfmtrc.json`: `bun fmt` の設定。`proseWrap: preserve` (日本語の段落を折り返さない) と `embeddedLanguageFormatting: off` (コードフェンス内を整形しない)。推敲対象の markdown の整形にも使う。このディレクトリの `bun fmt` も読む。
- `.ignore-none`: 空ファイル。`--ignore-path` に渡して、呼び出し元 cwd の `.textlintignore`・`.prettierignore`・`.gitignore` が対象を黙って除外するのを防ぐ (これらを渡さないと、textlint は除外されても終了コード 0 で指摘 0 件に見え、`bun fmt` は終了コード 2 になる)。
- `.gitignore`: `node_modules/` と `.cache/` を除外する。

## rule の設定

rule の有効・無効と options は `.textlintrc.json` が定める。textlint は options を preset の既定へマージせず、rule 単位で置換する。書かなかった rule は preset の既定のままで、書いた rule は値を丸ごと書き直す必要がある。

| preset               | rule                    | 値                                                                             | 理由                                                                                                                                                                 |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ja-technical-writing | `sentence-length`       | `max: 120`                                                                     | 既存文書の 1 文は 9 割が 90 字前後に収まるため。                                                                                                                     |
| ja-technical-writing | `no-mix-dearu-desumasu` | 本文・見出し・箇条書きとも「である」、`strict: true`                           | 文体を決める rule はこれ 1 つに絞る。                                                                                                                                |
| ja-technical-writing | `ja-no-weak-phrase`     | 無効                                                                           | 機械判定では誤検出が出るため。skill の意味層 (S2) が扱う。                                                                                                           |
| ja-technical-writing | `no-doubled-joshi`      | 無効                                                                           | 機械判定では誤検出が出るため。skill の意味層 (S3) が扱う。                                                                                                           |
| jtf-style            | `1.1.1.本文`            | 無効                                                                           | 多数決で敬体を要求し、`no-mix-dearu-desumasu` と矛盾する指摘を出すため。                                                                                             |
| jtf-style            | `1.1.2.見出し`          | 無効                                                                           | jtf-style のこの rule は検出と同時に autofix (句点の削除) を行い、検出だけにする設定が無い。autofix を避けるため無効にする。見出し末尾の句点は機械層では検出しない。 |
| jtf-style            | `1.1.3.箇条書き`        | 無効                                                                           | 文体を決める rule は `no-mix-dearu-desumasu` 1 つに絞るため。                                                                                                        |
| ai-writing           | `no-ai-list-formatting` | `disableBoldListItems: true`                                                   | 「**ラベル**: 説明」の形の箇条書きを許容するため、太字ラベルの検出だけを止める。装飾絵文字の検出は残す。                                                             |
| proofdict            | (rule 全体)             | `dictURL: https://azu.github.io/proof-dictionary/`、`autoUpdateInterval: 1000` | `dictURL` を渡さないと「Not found dictionary in Config」を報告する。                                                                                                 |

`2.1.5.カタカナ` は jtf-style の既定が無効で、`.textlintrc.json` には書かない。JTF の外来語辞書は「プラットフォーム → プラットホーム」「インタフェース → インターフェイス」のような表記を要求し、一般的な技術文書の表記と合わないため、無効のままにする。

preset に無い rule 名を書いても textlint は無視し、エラーにしない。`textlintrc.test.ts` が rule 名の実在を検査する。

## 起動方法

`node_modules` が無いときは `bun install --production --omit optional --cwd "<scripts の絶対パス>"` で入れる。整形の `bun fmt` は `node_modules` が無くても動く。以降は cwd を問わず、絶対パスで次のとおり呼ぶ。

```sh
bun --config="<scripts の絶対パス>/bunfig.toml" --tsconfig-override="<scripts の絶対パス>/tsconfig.json" "<scripts の絶対パス>/node_modules/textlint/bin/textlint.js" --config "<scripts の絶対パス>/.textlintrc.json" --ignore-path "<scripts の絶対パス>/.ignore-none" [--fix] <対象ファイルの絶対パス...>
bun --config="<scripts の絶対パス>/bunfig.toml" fmt --no-script --no-editorconfig --config="<scripts の絶対パス>/.oxfmtrc.json" --ignore-path="<scripts の絶対パス>/.ignore-none" [--check] <対象ファイルの絶対パス...>
```

- `--config="…/bunfig.toml"` は `bun` の直後に置く。省くと呼び出し元 cwd の `bunfig.toml` と `.env` が読まれ、`bunfig.toml` の `[fmt]` は `.oxfmtrc.json` より優先して整形に適用される。
- `--tsconfig-override` はスクリプトのパスより前に置く。省くと呼び出し元 cwd の `tsconfig.json` の `paths` によって、textlint の代わりに利用者のプロジェクトのファイルが実行される。
- `--no-script` を省くと、呼び出し元 cwd の `package.json` に `fmt` script がある場合に、整形の代わりにそれが実行される。
- `--no-editorconfig` は、呼び出し元の `.editorconfig` を整形に適用しないために付ける。
- cwd は呼び出し元のまま変わらない。相対パスの対象は呼び出し元の cwd 基準で解決される。
- `bun fmt` の整形結果は `bun.lock` ではなく、実行する Bun のバージョンで決まる。
- Bun 1.5 未満には組み込みの `bun fmt` が無いバージョン (1.4.3 等) がある。そのバージョンでは `bun fmt` が cwd の `package.json` の `fmt` script として解釈され、script があれば実行され、無ければ終了コード 1 になる。
- `node_modules` が無いと、textlint の起動は依存を取得せず、次の出力で終了コード 1 になる (パスはプレースホルダに置き換えてある)。

  ```
  error: Module not found "<scripts の絶対パス>/node_modules/textlint/bin/textlint.js"
  ```

- `--fix` を付けると自動修正が効く rule (全角半角スペース等) だけをその場で直す。修正できない指摘が残っていても、その内容は `--fix` の出力に載らない。終了コードは、自動修正をして error が残れば 1、自動修正が 0 件なら残件があっても 0 になる。残りは `--fix` 無しで再実行して確認する。
- `bun fmt` の `--check` は整形差分ありで終了コード 1、対象が見つからないと 2。`--check` 無しの書き込みモードは変更の有無を出力せず、終了コードは変更なしでも変更ありでも 0。

## 依存が入っていないときの挙動

rule が解決できない状態 (`node_modules` に rule パッケージが無い、`.textlintrc.json` の rule 名が誤っている等) で実行すると、rule が 1 つも読み込めないまま textlint が終了する。1 つでも解決できない rule があると、残りの rule も有効にならない。`bun.lock` が変わった後に `node_modules` を入れ直していない場合も、現行の `.textlintrc.json` の rule を解決できず同じ出力になる。この場合は `bun install --production --omit optional --cwd "<scripts の絶対パス>"` をやり直す。出力の先頭は次のとおり。

```
== No rules found, textlint hasn’t done anything ==

Possible reasons:
```

終了コードは 1。rule の解決失敗が「rule が 0 件」という形で現れる。

## 開発

このディレクトリで次を実行する。

```sh
bun ci            # devDependencies も入れる
bun test
bun run lint      # bun lint && bun fmt --check && bun check
bun run fix       # bun lint --fix && bun fmt
```

## 注意

- `.cache/`: proofdict の辞書キャッシュは `<scripts の絶対パス>/.cache/kvs-node-localstorage/` に作られる。呼び出し元の cwd には作られない。`.gitignore` で除外している。
- 無効にした rule を再び有効にしたいときは、その rule の値を `true` (既定の options) か options のオブジェクトに置き換える。
