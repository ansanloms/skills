# playwright-cli

playwright-cli でブラウザを駆動し Web 画面をブラックボックスで検証する操作リファレンス。

エージェント向けの操作手順は [SKILL.md](./SKILL.md) にある。この README は人間向けの概要と、skill を修正するときの追加要件を記す。

## 概要

ページ遷移・スナップショット・クリック/入力/セレクト・スクリーンショットで画面の動作を実操作で確認する。コンソールエラーとネットワークリクエストを確認し、バグ再現や不具合調査の手がかりを採る。

要素は ref ベースで操作する。snapshot で ref を取得し、その ref をコマンドに渡す。セッション分離 (`-s=name`) で複数画面を並行検証できる。

コンテナや自己署名証明書のローカル HTTPS 環境では config ファイル (`--no-sandbox`/`ignoreHTTPSErrors`) を指定する。SP 画面検証は config の `viewport` で指定する (`deviceScaleFactor`/`isMobile` は併記しない)。

操作コマンドが出力する Playwright コードを収集し、動作確認済みコードとしてテストへ転写できる。試験仕様 (spec) 駆動のワークフローは本 skill の対象外。spec を介さない ad-hoc な画面検証に使う。ソースの読解だけで答えが出る調査と、ブラウザを使わない HTTP/API の確認にも使わない。

## 修正時の追加要件

リポジトリ共通のルール (lint、`empirical-prompt-tuning` での磨き、PR 作成手順) は [CLAUDE.md](../CLAUDE.md) に従う。この skill 固有の追加要件は次のとおり。

SKILL.md の前提・MUST・落とし穴 (ref の取り直し、`--no-sandbox`/`ignoreHTTPSErrors` の条件と既定、viewport 指定、生成コードの収集、プレースホルダ規約) を保つ。
