# jp-shopping-receipt-parser

[![npm version](https://img.shields.io/npm/v/jp-shopping-receipt-parser)](https://www.npmjs.com/package/jp-shopping-receipt-parser)
[![CI](https://github.com/LimeIvy/shopping-receipt-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/LimeIvy/shopping-receipt-parser/actions/workflows/ci.yml)

OCR and structured parsing for Japanese shopping receipts. Extract product names, line-item amounts, store names, purchase dates, and totals from receipt images as JSON or CSV.

Designed specifically for Japanese-language receipts and Japanese yen (JPY). Product names may contain Latin letters and digits. Receipts in other languages or currencies are unsupported.

[日本語のREADME](README.md)

## Features

- Japanese OCR using PP-OCRv6 Small
- WebGPU acceleration with automatic WASM fallback
- Optional image correction and overlapping tiles for long receipts
- Spatial reconstruction of text rows, Web Worker execution, and cancellation
- ESM and TypeScript declarations
- Local image processing without uploading receipt images or extracted data

## Installation

```sh
npm install jp-shopping-receipt-parser
```

## Usage

```ts
import { parseReceipt, toCSV } from 'jp-shopping-receipt-parser';

const input = document.querySelector<HTMLInputElement>('input[type=file]');
const file = input?.files?.[0];
if (file) {
  const receipt = await parseReceipt(file);
  console.log(receipt);
  console.log(toCSV(receipt));
}
```

Example result using fictional data:

```json
{
  "storeName": "サンプルスーパー",
  "date": "2026-12-19",
  "total": 198,
  "items": [{ "name": "牛乳", "amount": 198 }]
}
```

For text that has already been recognized, use `parseReceiptText(text)` in a browser or Node.js 20+. Text-only users can omit the optional OCR dependency with `npm install --omit=optional jp-shopping-receipt-parser`.

## Advanced usage

```ts
import { createReceiptParser } from 'jp-shopping-receipt-parser';

const parser = createReceiptParser({ executionProvider: 'auto' });
try {
  const result = await parser.parseDetailed(file);
  console.log(result.receipt, result.warnings);
} finally {
  await parser.dispose();
}
```

`executionProvider` supports `auto`, `wasm`, and `webgpu`. Module-worker-compatible bundlers can use `worker: true`. When serving WASM assets independently, copy the standard and JSEP `ort-wasm-simd-threaded` `.mjs` and `.wasm` files from `onnxruntime-web/dist` into a public directory and pass its absolute URL as `wasmPaths`.

See the [Japanese API reference](README.md#apiリファレンス) for the complete option list, output formats and cancellation examples.

## Runtime and limitations

Image OCR requires a browser with Canvas and WebAssembly. WebGPU requires a secure context and compatible hardware. The first use downloads model files from Hugging Face unless custom model URLs are configured. Receipt images and recognized text are processed locally.

This is an early release. Recognition can miss fields or produce incorrect results, particularly with complex layouts and low-quality photographs. Verify extracted values against the original receipt. Full browser compatibility and hardware GPU benchmarks remain under evaluation.

## Development and license

Run `npm ci`, `npm test` and `npm run dev` from a local clone to try the example. Report issues via [GitHub Issues](https://github.com/LimeIvy/shopping-receipt-parser/issues) using fictional sample data.

MIT licensed. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party models, libraries and dataset attribution.
