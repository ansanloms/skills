---
name: infra-architecture
description: >-
  インフラ構成図 (アーキテクチャ図) を draw.io 形式で作成・編集するツール。
  AWS / Google Cloud / Azure の各サービスアイコン、オンプレミスのサーバ・ネットワーク機器・ラック、Kubernetes のアイコンを用いた構成図 (単一クラウド・マルチクラウド・ハイブリッド・オンプレ) を XML で生成し、PNG (確認用) と drawio XML を埋め込んだ編集可能 SVG (.drawio.svg, 成果物) にエクスポートする。
  システム構成・インフラ設計・ネットワーク構成・クラスタ構成を図にする場面、構成図の .drawio ファイルを操作する場面で使用する。フローチャート・シーケンス図・ER 図などベンダーアイコン不要の汎用図は対象外 (mermaid 等を使う)。
---

# Infra Architecture (draw.io) skill

## 引数

この skill は引数を受け取らない。呼び出しは `/infra-architecture` のみで使用する。

## 前提

PNG/SVG エクスポートが必要な場合は draw.io CLI が必要。幾何チェック (`scripts/check-readability.ts`) の実行には Bun 1.5 以上が必要 (実行時の依存パッケージは無く、`bun install` は不要)。

`references/` のコマンド例の `<skill の絶対パス>` と `<skill>` は `${CLAUDE_SKILL_DIR}` を指す。パスの先頭が `${` で始まる変数の形のまま見えている場合は、skill として読み込まれていない。その場合はこの `SKILL.md` があるディレクトリの絶対パスに読み替える。理由: その変数はシェルでは空になる。

## 推奨ワークフロー

0. 図に登場する provider を特定し、該当する provider 別リファレンス (下表) を読む。複数 provider が混在する図は該当するものを全部読む
1. `.drawio` ファイルを XML 形式で作成 (これが編集用ソース = source of truth)。コンテナ無しで方向性のある流れだけの部分は `--layout verticalFlow`/`horizontalFlow` で自動配置してもよい (詳細は drawio-cli.md)。構成図本体 (コンテナの空間配置に意味がある) は手で配置する
2. PNG を一時ディレクトリ (例: `/tmp`) に出力して描画を確認する。確認する観点はアイコン表示・文字化け・テキスト切れで、これは確認用の出力のため成果物には残さない
3. SVG にエクスポートし、見やすさの幾何チェックを走らせる (線の重なり・凡例被り・無関係ノード貫通・枠貫通)。詳細は [readability-checks.md](./references/readability-checks.md)
4. 手順 2・3 で問題があれば `.drawio` の XML を修正して戻る
5. 完成したら `-e` (`--embed-diagram`) 付きで SVG にエクスポートする。これが成果物の `diagram.drawio.svg` になる
6. 成果物は編集用ソースの `diagram.drawio` と配布用の `diagram.drawio.svg` の両方を残す
7. 成果物に対して検証チェックリスト (下記「検証」) を実行し、結果を報告に含める

手順 2 の PNG 目視と手順 3 の幾何チェックは別物として両方走らせる。理由は [readability-checks.md](./references/readability-checks.md) の冒頭にある。

図の修正は必ず `.drawio` 側で行い、再エクスポートして `diagram.drawio.svg` を更新する。`diagram.drawio.svg` を直接編集・Read しない。大半が描画データでトークンを浪費し、手編集しても再エクスポートで上書きされる。

## 使用例

### AWS 構成図 (最小構成)

EC2 と RDS を矢印で繋ぐ最小構成の例。

```xml
<mxfile host="app.diagrams.net">
  <diagram name="example">
    <mxGraphModel>
      <root>
        <mxCell id="0"/><mxCell id="1" parent="0"/>
        <mxCell id="ec2" value="EC2" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.ec2;fillColor=#ED7100;strokeColor=#ffffff;aspect=fixed;verticalLabelPosition=bottom;labelPerimeter=1;verticalAlign=top;fontSize=12;fontFamily=Helvetica;" vertex="1" parent="1">
          <mxGeometry x="100" y="100" width="78" height="78" as="geometry"/>
        </mxCell>
        <mxCell id="rds" value="RDS" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.rds;fillColor=#2E73B8;strokeColor=#ffffff;aspect=fixed;verticalLabelPosition=bottom;labelPerimeter=1;verticalAlign=top;fontSize=12;fontFamily=Helvetica;" vertex="1" parent="1">
          <mxGeometry x="300" y="100" width="78" height="78" as="geometry"/>
        </mxCell>
        <mxCell id="e1" style="edgeStyle=orthogonalEdgeStyle;" edge="1" source="ec2" target="rds" parent="1">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

アイコンの style の `labelPerimeter=1` は、ラベルがシェイプの外にあるアイコンに付ける。既存の図に足すアイコンにも付ける。ラベル側から入るエッジはアイコンではなくラベルの端で止まり、ラベルの文字を横切らない。適用される条件は [xml-format.md](./references/xml-format.md) の「テキスト配置」にある。

他 provider の最小構成例は各 provider リファレンスにある。

## provider 別リファレンス

| 対象                                                                | ライブラリ (style 方言)                                                                    | リファレンス                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------ |
| AWS                                                                 | `mxgraph.aws4.resourceIcon` + `resIcon`                                                    | `references/aws-architecture.md`           |
| Google Cloud                                                        | `mxgraph.gcp2.<name>`                                                                      | `references/gcp-architecture.md`           |
| Azure                                                               | `image=img/lib/azure2/<category>/<Name>.svg`                                               | `references/azure-architecture.md`         |
| オンプレ・汎用ネットワーク・Cisco・ラック・Kubernetes・ハイブリッド | `mxgraph.networks.*` / `mxgraph.cisco19.*` / `mxgraph.rack.*` / `mxgraph.kubernetes.icon2` | `references/generic-infra-architecture.md` |

## 構成図の共通原則

粒度 (俯瞰図と詳細図)・コネクタの色と線種・凡例・命名など、provider に依存しない構成図の原則は [architecture-principles.md](./references/architecture-principles.md) を参照。

## XML 形式の詳細

mxCell 構造、style 属性、グループ・コンテナ、接続ポイントなど詳細は [xml-format.md](./references/xml-format.md) を参照。

## レイアウトとスタイル

フォント設定、テキストサイズ、日本語幅の確保、図形の配置順序、エッジのルーティングなど詳細は [layout-best-practices.md](./references/layout-best-practices.md) を参照。

## draw.io CLI

CLI の所在、Mermaid から `.drawio` への変換、`--layout` による自動レイアウト、ブラウザ URL 出力など詳細は [drawio-cli.md](./references/drawio-cli.md) を参照。

## エクスポート

PNG/SVG の出力コマンドと出力ファイルの規則の詳細は [export.md](./references/export.md) を参照。

## 見やすさの検証

線の重なり・凡例被り・無関係ノードの貫通・枠の貫通といった見やすさの欠陥は、PNG 目視ではなく `.drawio` と SVG の座標から幾何的に検査する。チェッカ `scripts/check-readability.ts` の実行方法、4 観点の定義、正当な交差のポリシー、限界は [readability-checks.md](./references/readability-checks.md) を参照。

## 検証

完成した成果物 (`diagram.drawio` と `diagram.drawio.svg`) に対して、成果物とする直前に検査する。作業中の確認 (推奨ワークフロー手順 2・3) と観点は同じだが、本節は最終成果物への実行と結果の記録を義務にする。

判定は ○/×/対象外の 3 値で、項目ごとに成果物の該当箇所へ戻って付ける。対象外は、該当箇所が無いか検証できない項目に付ける。× には該当箇所と根拠を、対象外には理由を付け、全項目の判定を報告に含める。

- `[critical]` は × のとき成果物として成立しない項目を指す。`[critical]` の項目がすべて ○ のときだけ検証を成功とする。`[critical]` の項目に × か対象外が 1 つでもあれば失敗とし、対象外による失敗はその旨を報告に書く。
- error は、成立はするが成果物とする前に修正が要る欠陥を指す。
- × が出たら成果物を直してよい。直したら、その項目と修正が影響する項目を判定し直し、直した内容を報告に残す。
- 機械判定の項目 (形式 3) は終了コードを項目の写像どおりに転記し、読解で判定し直さない。写像に無い終了コード (コマンド不在等) は対象外とし、終了コードとエラーの要旨を理由に書いて検査を続ける。

### 形式

1. `[critical]` 配布用の `diagram.drawio.svg` が、最終版の `.drawio` から `-e` (`--embed-diagram`) 付きでエクスポートされている。埋め込みの有無は `.drawio.svg` の `content` 属性に mxfile が含まれるかを grep で確認する (Read で全文を読まない)。
2. `[critical]` 編集用ソースの `.drawio` と配布用の `.drawio.svg` の両方が成果物として残っている。
3. 幾何チェックが error を出さない。判定: `"${CLAUDE_SKILL_DIR}/scripts/run" check-readability --drawio <対象.drawio> --svg <対象.drawio.svg>` の終了コード 0 で ○、1 で標準出力に `[ERROR]` の行があれば ×。終了コードが 2 の場合 (入力の誤り、またはランチャーが起動できていない) と、1 で標準出力が空の場合 (bun がチェッカを起動できていない) は、対象外とする。コマンドと入力の詳細は [readability-checks.md](./references/readability-checks.md)。見ないもの: ラベル文字の幅、回転・拡大を含む図 (目視 3・4 が担当)。× のとき error。

   `scripts/run` は `bun` に、skill の `bunfig.toml` と `tsconfig.json` を指定し、auto-install を止めて CLI を起動する。`bun` で `check-readability.ts` を直接起動しない。理由: bun は既定で呼び出し元の cwd にある `bunfig.toml`・`.env`・`tsconfig.json`・`.npmrc` を読む。`tsconfig.json` の `paths` によっては、CLI の代わりに利用者のプロジェクトのファイルが実行される。

### 目視 (PNG)

PNG を一時ディレクトリへ出力して確認する。draw.io CLI が使えず PNG を出力できない環境では、本観点の項目を環境要因の対象外とし、未確認である旨を報告に書く。

1. `[critical]` アイコンが空表示になっていない (resIcon 名の誤り等)。
2. `[critical]` 日本語が豆腐になっていない (fontFamily 未指定)。
3. テキストが途切れていない。× のとき error。
4. エッジがノードラベル・エッジラベルの文字を横切っていない。× のとき error。直し方は [troubleshooting.md](./references/troubleshooting.md) の「エッジがノードのラベルを横切る」にある。

## トラブルシューティング

詳細は [troubleshooting.md](./references/troubleshooting.md) を参照。

## アイコン名の調べ方

ライブラリを横断したアイコン名の調べ方 (app.asar の grep、shape 索引の検索、最終判定の方法) は [icon-lookup.md](./references/icon-lookup.md) を参照。

## 外部リンク

- [draw.io 公式ドキュメント](https://www.drawio.com/doc/)
- [draw.io XML format](https://www.drawio.com/doc/faq/diagram-source-edit)
- [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/)
- [Google Cloud アーキテクチャ図のアイコン](https://cloud.google.com/icons)
- [Azure architecture icons](https://learn.microsoft.com/azure/architecture/icons/)
- [jgraph/drawio-mcp (公式 drawio skill)](https://github.com/jgraph/drawio-mcp)

## 謝辞

`references/` の一部 (drawio-cli・xml-format・troubleshooting・layout-best-practices) は jgraph/drawio-mcp の drawio skill (Apache License 2.0) を翻訳・改変して取り込んでいる。
