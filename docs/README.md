# Spice documentation

このディレクトリは Spice の現行仕様、進捗、開発引き継ぎ情報を集約する。

## 現在の基準

- `master`: Legacy 4.0 の基準実装。2026-08-18 時点の旧ランタイムを保持する。
- `agent/parser-model-refactor`: 現行の次世代実装ブランチ。Draft PR #1 の作業対象。
- 現行開発の基準 HEAD（文書作成時）: `08df65be575f4bfabb75b1d4b5a30845b3170476`
- PR #1 の CI: workflow `test` run #112 が成功。

## 文書

- [`legacy4.0.md`](./legacy4.0.md): リファクタ前の Legacy 4.0 の凍結仕様と既知問題。
- [`SPECIFICATION.md`](./SPECIFICATION.md): 現行次世代実装の仕様、データモデル、対応範囲、非対応範囲。
- [`PROGRESS.md`](./PROGRESS.md): master と Draft PR #1 を含む進捗、完了項目、残件、検証状況。
- [`HANDOFF.md`](./HANDOFF.md): 次の担当者/Codex/エージェント向けの作業開始点、設計上の不変条件、優先順位、回帰確認手順。

## プロジェクトの位置づけ

Spice は SPICE ネットリストから、電気的トポロジーを崩さず読みやすい SVG 回路図を生成するブラウザベースの可視化ツールである。

現時点では SPICE シミュレータではない。動作点、過渡解析、AC 解析、電圧/電流計算、半導体デバイス方程式の数値解法は実装対象外である。

ネットリストには元の回路図の幾何配置情報が通常含まれないため、目標は元図の完全復元ではなく、トポロジー的に正しく読みやすい回路図の自動生成である。
