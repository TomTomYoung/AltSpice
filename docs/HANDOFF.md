# 開発とテスト

[現行仕様](SPECIFICATION.md) · [検証結果](PROGRESS.md) · [操作ガイド](GUIDE.md)

## 起動と動作確認

`index.html` を直接開きます。通常の起動にはビルド不要です。配布用の単一ファイルはリポジトリ直下で `node tools/standalone.js` を実行して生成します。出力はカレントディレクトリの `Spice.html` です。元の HTML とスクリプトの順序を共有し、既存ファイルを上書きしません。

## 作図とネットリスト生成

`draft.js` が接続と生成、`builder.js` と `builder.css` が作図画面です。部品を増やす場合は定義の端子順、記号、取込と再解析を同時に確認します。`node tests/draft.test.js` で接続・検査・再取込を確認できます。Playwright と Chromium がある環境では `python3 tests/draft_e2e.py` で実際に部品を置き、配線し、.cir と JSON を保存して再度読み込みます。環境変数 CHROMIUM で実行ファイルを指定できます。CIR_FILE を指定すると試験の分圧回路をそのファイルに保存します。

## 記号の更新

記号と選択画面の原本は [TomTomYoung/vector](https://github.com/TomTomYoung/vector) の `src/model/symbols/` と `src/ui/symbolBrowser.js` にあります。信頼できるチェックアウトを隣の `../vector` に用意し、Node.js 24で次を実行します。実行時にVectorは不要です。

```sh
node tools/sync-symbols.mjs ../vector
node tools/sync-symbols.mjs ../vector --check
```

`vector-symbols.js` は評価済みSVGパスと検索画面を含む生成物です。手で編集せず再生成します。接続済み部品の選択肢や描画方向は `annotations.js` で管理します。新しい記号を追加するときは端子の順序と既存の配線用の余白を確認してください。

## 回帰テスト

GitHub Actions の [.github/workflows/test.yml](../.github/workflows/test.yml) は Node.js 22 と jsdom 24.1.3 を使用します。ローカルではリポジトリ直下から次を実行します。

```sh
npm install --no-save --no-package-lock jsdom@24.1.3
node -e "const fs=require('node:fs'),cp=require('node:child_process'); for(const f of fs.readdirSync('tests').filter(x=>x.endsWith('.test.js'))) cp.execFileSync(process.execPath,['tests/'+f],{stdio:'inherit'})"
```

ブラウザを使った追加試験は Python と Playwright で実行できます。CI の jsdom テストとは別に実行してください。

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_e2e.py
```

インストール済みの Chromium を使う場合は、環境変数 `CHROMIUM` に実行ファイルのパスを設定できます。試験中の CDN リクエストは遮断します。外部ライブラリを更新したときは、通常のブラウザでも D3、dagre、ELK の読み込みと描画を別に確認してください。

## 変更する場所

| 目的 | 主なファイル | 確認するテスト |
| --- | --- | --- |
| 構文と端子の追加 | `parser.js`、`graph-utils.js` | parser、graph-utils |
| 値・階層の展開 | `parameter-engine.js`、`parameter-integration.js` | parameter-engine、parameter-browser |
| 記号と接続位置 | `components.js`、`device-symbols.js`、`controlled-source-integration.js`、`subcircuit-integration.js` | browser-smoke、rendering-regression |
| 信号の段、電源と部品の向き | `schematic-layout.js`、`schematic-routing.js` | schematic-layout、schematic-routing |
| 部品の配置、端子方向、配線探索 | `obstacle-routing-integration.js`、`obstacle-router.js`、`net-trunk.js` | obstacle-router、net-trunk、rendering-regression |
| 交差、接続点、ラベルと SVG | `net-trunk-integration.js` | rendering-regression、browser_e2e |
| 画面・編集・出力 | `index.html`、`studio.css`、`workbench.js`、`app.js` | browser-smoke、rendering-regression、browser_e2e |
| 比較用の配置 | `layout-engine.js`、`manual-layout.js` | browser_e2e |

## 実装上の注意

- 新しい部品では最初に電気端子と参照名を切り分けます。モデル名、F/H の制御元、X の定義名をネットとして登録しないでください。未知の素子は警告を出して元の論理行を保持します。
- `pins` と `nodes[id].pins` が電気接続の根拠です。配置用の辺や描画の都合で電気ノードを追加しないでください。サブ回路を開いたときは展開済みの一組だけを部品表と描画に渡します。
- `partTerminals` のアンカーは記号の実端子と一致させます。端子の位置や向き、部品の矩形、引き出し線、幹線の予約を順に点検します。並列 BJT の再現例は [9月の監査記録](RENDERING_AUDIT.md) にあります。
- `lastSchematicRoutingStats` だけで判定せず、`lastSchematicGeometry.segments` から同一ネットの連続性を検査します。障害物を置いた場合と、回避できない場合の警告も維持します。
- ドラッグ中は候補枠だけを変更し、位置確定時に再計算します。表示倍率・パンの変更で再配線しません。SVG と PNG は同じ変換前の範囲を参照します。
- `tests/runtime-harness.js` は HTML のローカルスクリプトを本番順に読みます。追加時には `index.html` と CI の構文検査対象を確認します。資料を変える場合は、操作、仕様、検証済みの事実を各文書へ分けて記録します。
