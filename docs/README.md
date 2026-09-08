# Spice documentation

このディレクトリは Spice の現行仕様、進捗、開発引き継ぎ情報を集約する。

## 現在の基準

- `master`: normalized schematic runtime。PR #1 は 2026-09-08 に統合済み。
- 今回の監査基準: `77d13226a70aa38bd396023528cfe52ded5aebf8`。
- 基準 master の CI: workflow `test` run #121 が成功。
- レンダリング修正は `fix/rendering-audit` ブランチ。統合前は master には含まれない。
- Legacy 4.0 は履歴と `legacy4.0.md` を参照する。

## 文書

- [`legacy4.0.md`](./legacy4.0.md): リファクタ前の Legacy 4.0 の凍結仕様と既知問題。
- [`SPECIFICATION.md`](./SPECIFICATION.md): 現行次世代実装の仕様、データモデル、対応範囲、非対応範囲。
- [`PROGRESS.md`](./PROGRESS.md): 統合後の master と描画修正の進捗、完了項目、残件、検証状況。
- [`HANDOFF.md`](./HANDOFF.md): 次の担当者/Codex/エージェント向けの作業開始点、設計上の不変条件、優先順位、回帰確認手順。

- [`RENDERING_AUDIT.md`](./RENDERING_AUDIT.md): 今回の修正、再現例、アルゴリズム評価、検証結果と残件。

## プロジェクトの位置づけ

Spice は SPICE ネットリストから、電気的トポロジーを崩さず読みやすい SVG 回路図を生成するブラウザベースの可視化ツールである。

現時点では SPICE シミュレータではない。動作点、過渡解析、AC 解析、電圧/電流計算、半導体デバイス方程式の数値解法は実装対象外である。

ネットリストには元の回路図の幾何配置情報が通常含まれないため、目標は元図の完全復元ではなく、トポロジー的に正しく読みやすい回路図の自動生成である。

