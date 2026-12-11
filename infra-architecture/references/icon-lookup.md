# アイコン名の調べ方

サービス名やプロダクト名からステンシル名・画像パスを**推測して書いてはならない**。推測が外れると、アイコンが無効な名前として空表示になる (エラーにならず黙って空になる)。一次情報源は次の 2 つ。

## draw.io 本体の app.asar を grep する

resIcon 名やステンシル名の一次情報源は、実際のレンダリングに使う drawio 本体にバンドルされたシェイプ定義 (`app.asar`)。実際に使うレンダラと同一なので最も確実。

### app.asar の場所を特定する

`app.asar` の場所は環境依存 (`/opt/drawio/resources/` や nix の `share/lib/drawio/resources/` など)。決め打ちせず、インストール先から発見する。

```bash
ASAR=$(find -L "$(dirname "$(dirname "$(readlink -f "$(which drawio)")")")" -name app.asar 2>/dev/null | head -1)
echo "$ASAR"
```

### ステンシル名を grep で確認する

```bash
grep -aoE 'mxgraph\.<lib>\.[a-z0-9_]+' "$ASAR" | sort -u
```

grep で見つかれば有効。ただし**grep の不在は「無効」を意味しない**。app.asar の格納形式の都合で、有効なのに plaintext grep に現れない名前がある (例: AWS の `eks_cloud`)。`resIcon=` 接頭辞付きの grep は特に取りこぼしが多いので使わない。最終的な真偽は PNG レンダリングで判定する (後述)。

### ライブラリ別の grep

`mxgraph.<lib>.` 形式のライブラリは上のパターンの `<lib>` を替えて一覧を取る。取得コマンドと出力は各 provider ファイルにある。

- AWS の resIcon 例: [aws-architecture.md](./aws-architecture.md) の「resIcon 名の確認」
- GCP (`mxgraph.gcp2.*`): [gcp-architecture.md](./gcp-architecture.md) の「gcp2 名の正規の取得元」
- 汎用ネットワーク (`mxgraph.networks.*`)・ラック (`mxgraph.rack.general.*`): [generic-infra-architecture.md](./generic-infra-architecture.md)

#### Azure (`azure2`)

`azure2` はステンシル名ではなく画像ファイルのパス (`img/lib/azure2/<category>/<Name>.svg`) を `image=` に指定する方式なので、grep パターンもパス形式にする。

```bash
grep -aoE 'img/lib/azure2/[a-z_]+/[A-Za-z0-9_]+\.svg' "$ASAR" | sort -u | head -3
```

```
img/lib/azure2/compute/Azure_Compute_Galleries.svg
img/lib/azure2/compute/Azure_Spring_Cloud.svg
img/lib/azure2/compute/Mesh_Applications.svg
```

grep は一部しか拾わないため、`azure2` の網羅調査は索引を優先し、grep は存在確認に使う。

## jgraph/drawio-mcp の shape 索引 (search-index.json) を引く

jgraph/drawio-mcp リポジトリは `shape-search/search-index.json` という shape 索引を配布している。各要素は `{style, w, h, title, tags, type}` の形。app.diagrams.net (Web 版 draw.io) の `app.min.js` から生成されたもので、`title` (表示名) から `style` を逆引きできる。

```bash
curl -sL https://raw.githubusercontent.com/jgraph/drawio-mcp/main/shape-search/search-index.json -o search-index.json
```

`node -e` や `jq` で `title`/`tags`/`style` を検索する。索引は Web 版由来なので、手元の Desktop 版と差がある場合がある。最終判定は PNG 描画で行う (後述)。

索引にある `image=data:image/svg+xml,...` 形式のインライン画像 style (GCP の新プロダクト用アイコン等) は 1 個あたり数 KB になるため、手書き XML には推奨しない。

検索は `style` の部分一致で対象ライブラリを絞り、`title` や `prIcon` を引く。例は次のファイルにある。

- Azure (`title` の部分一致): [azure-architecture.md](./azure-architecture.md) の「名前の取得元」
- Cisco・Kubernetes (`prIcon` の一覧): [generic-infra-architecture.md](./generic-infra-architecture.md)

## 最終判定は PNG 描画

grep や索引検索で候補を絞っても、最終的な真偽は PNG レンダリングで判定する。アイコンが空表示になったら名前が誤り。複数候補があるときは、1 枚の `.drawio` に並べて一度に PNG 描画すると効率がよい。
