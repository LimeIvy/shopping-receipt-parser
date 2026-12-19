# jp-shopping-receipt-parser

[![npm version](https://img.shields.io/npm/v/jp-shopping-receipt-parser)](https://www.npmjs.com/package/jp-shopping-receipt-parser)
[![CI](https://github.com/LimeIvy/shopping-receipt-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/LimeIvy/shopping-receipt-parser/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

日本語の買い物レシートに特化したOCR・構造化パーサーです。レシート画像から商品名・明細金額・店名・購入日・支払合計を抽出し、JSONまたはCSVで返します。

対象は日本語・日本円で記載されたレシートです。英数字を含む商品名も認識できます。海外のレシートや他言語・他通貨の解析は未対応です。

[English README](README.en.md)

## 特徴

- PP-OCRv6 Smallによる日本語OCR
- WebGPUによる推論とWASMへの自動切り替え
- 画像補正、長いレシートの分割認識、座標ベースの明細解析
- Web Workerによるバックグラウンド処理とキャンセル
- TypeScript型定義、JSON・CSV出力
- レシート画像や認識結果を外部APIへ送信せず、ブラウザ内で処理

## インストール

```sh
npm install jp-shopping-receipt-parser
```

ES Modules対応のブラウザアプリ（Vite、Reactなど）で利用できます。Node.js 20以上ではOCR済みテキストの解析機能を利用できます。

## 使い方

```ts
import { parseReceipt, toCSV } from 'jp-shopping-receipt-parser';

const input = document.querySelector<HTMLInputElement>('input[type=file]');
const file = input?.files?.[0];
if (file) {
  const receipt = await parseReceipt(file);
  console.log(receipt);
  console.log(toCSV(receipt, { bom: true }));
}
```

JSON出力例（架空のレシート）

```json
{
  "storeName": "サンプルスーパー",
  "date": "2026-12-19",
  "total": 326,
  "items": [
    { "name": "牛乳", "amount": 198 },
    { "name": "おにぎり", "amount": 128 }
  ]
}
```

CSV出力例

```csv
"storeName","date","total","productName","amount"
"サンプルスーパー","2026-12-19","326","牛乳","198"
"サンプルスーパー","2026-12-19","326","おにぎり","128"
```

`parseReceipt(file, { format: 'csv' })` で直接CSVを取得することもできます。

## OCR済みテキストの解析

```ts
import { parseReceiptText } from 'jp-shopping-receipt-parser';

const receipt = parseReceiptText('サンプル商店\n2026/12/19\n牛乳 198\n合計 198');
```

テキスト解析のみを使用する場合は `npm install --omit=optional jp-shopping-receipt-parser` でONNX Runtime Webのインストールを省略できます。

## 詳細設定

```ts
import { createReceiptParser } from 'jp-shopping-receipt-parser';

const parser = createReceiptParser({
  executionProvider: 'auto',
  onProgress: console.log,
  preprocess: { deskew: true, tileAspectRatio: 3 }
});

try {
  await parser.ready();
  const result = await parser.parseDetailed(file);
  console.log(result.receipt, result.warnings);
} finally {
  await parser.dispose();
}
```

`parseReceipt()` はモデルを共有します。共有モデルは `disposeReceiptParser()` で解放できます。独立したインスタンスでは `dispose()` を使用してください。

### ParserOptions

| オプション | 既定値 | 説明 |
| --- | --- | --- |
| `executionProvider` | `auto` | WebGPUを優先し、失敗時にWASMで再試行。`webgpu`・`wasm`も指定可能 |
| `maxSide` | `1920` | 入力画像の長辺上限（320〜4096）。分割有効時は幅と画素数で制限 |
| `worker` | `false` | Web Workerで処理する |
| `workerFactory` | — | 独自Worker生成関数 |
| `cache` | `true` | モデルのCache Storage利用 |
| `timeoutMs` | `180000` | モデル取得タイムアウト（ミリ秒） |
| `modelUrls` | — | 検出・認識モデルと辞書のURL（`det`、`rec`、`dict`） |
| `wasmPaths` | — | WASMファイルの取得先 |
| `onProgress` | — | 処理状況の通知 |
| `onDownloadProgress` | — | 取得済みバイト数の通知（`url`、`loaded`、`total`） |
| `preprocess` | — | `crop`、`perspective`、`deskew`、`contrast`、`tileAspectRatio` |

画像補正は任意で有効化できます。背景や紙質によって結果が変わります。`tileAspectRatio` は1〜8を指定できます。

### Web WorkerとWASMの配信

モジュールWorker対応のバンドラーを使用する場合は `worker: true` を指定できます。WASMを独自配信する場合、`node_modules/onnxruntime-web/dist/` から以下を公開ディレクトリへコピーしてください。

- `ort-wasm-simd-threaded.mjs`
- `ort-wasm-simd-threaded.wasm`
- `ort-wasm-simd-threaded.jsep.mjs`
- `ort-wasm-simd-threaded.jsep.wasm`

たとえばViteの `public/ocr-wasm/` へ配置した場合は以下のように設定します。

```ts
const parser = createReceiptParser({
  executionProvider: 'auto',
  worker: true,
  wasmPaths: new URL('/ocr-wasm/', location.href).href
});
```

WebGPUはHTTPSやlocalhostなどのセキュアコンテキストで利用できます。`wasmPaths` は同じ実行環境のONNX Runtimeの共有設定です。

### キャンセル

```ts
const controller = new AbortController();
const pending = parser.parseDetailed(file, { signal: controller.signal });

// キャンセルボタンなどから呼び出す
controller.abort();

try {
  await pending;
} catch (error) {
  if (!controller.signal.aborted) throw error;
}
```

実行中の単一推論が終了するまで待つ場合があります。

## APIリファレンス

| API | 戻り値 | 説明 |
| --- | --- | --- |
| `parseReceipt(image, options?)` | `Promise<Receipt \| string>` | 画像を解析 |
| `createReceiptParser(options?)` | `ReceiptParser` | 独立したパーサーを生成 |
| `disposeReceiptParser()` | `Promise<void>` | 共有パーサーを解放 |
| `parseReceiptText(text, options?)` | `Receipt \| string` | OCR済みテキストを解析 |
| `parseReceiptTextDetailed(text, blocks?)` | `TextReceiptDetails` | 座標付きテキストの詳細解析 |
| `toCSV(receipt, options?)` | `string` | CSVへ変換 |

`ReceiptParser` は `ready()`、`parse()`、`parseDetailed()`、`dispose()` を提供します。詳細解析結果には `receipt`、`text`、`warnings`、`unclassified` と画像OCR時の `blocks` が含まれます。座標は補正・縮小後の画像を基準とします。

- 未検出の店名、日付、合計は `null` です。CSVでは空欄になります。
- 金額は印字された明細の行合計（日本円）です。税や値引き等により明細の和と支払合計が異なる場合があります。
- CSV出力では既定で数式インジェクション対策を行います。`excelSafe: false` で無効化、`bom: true` でBOMを追加できます。商品が0件の場合、商品情報を空欄にした1行を出力します。

## 動作条件と通信

画像OCRにはCanvasとWebAssemblyが必要です。初回のモデル取得時にはネットワーク通信が発生します。既定の取得先はHugging FaceのPaddlePaddleモデルリポジトリです。画像や抽出データは送信されません。

このライブラリは開発初期のバージョンです。斜め撮影、強い影、折れたレシート、ロゴのみの店名や複雑な明細では誤認識・未検出があり得ます。解析結果を原本と照合してください。実GPUでの速度比較および全ブラウザの実動作は検証途上です。

## サンプル・開発

```sh
git clone https://github.com/LimeIvy/shopping-receipt-parser.git
cd shopping-receipt-parser
npm ci
npm test
npm run dev
```

ターミナルに表示された `Local` のURLを開くとサンプルが表示されます。既定は [http://localhost:8000/](http://localhost:8000/) です。ポート8000が使用中の場合はViteが別のポートを選択します。

不具合報告や改善提案は [Issues](https://github.com/LimeIvy/shopping-receipt-parser/issues) へお願いします。再現用には架空のレシートデータをご利用ください。

## ライセンス

[MIT License](LICENSE)

OCRにはPaddlePaddleのPP-OCRv6 Smallを使用しています。モデル、外部ライブラリ、評価に使用したデータセットにはそれぞれの提供元のライセンスが適用されます。詳しくは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。
