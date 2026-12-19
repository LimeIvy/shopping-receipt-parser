# 開発・検証

## ローカル環境

Node.js 24を推奨します。Node.js 20・22・24でユニットテストを実行するCIを設定しています。

```sh
npm ci
npm test
```

ブラウザでサンプルを実行する場合は `npm run dev` を実行し、ターミナルの `Local` に表示されたURLを開きます。既定は `http://localhost:8000/` です。ポートが使用中の場合はViteが別のポートを選択します。

## ブラウザ互換性

```sh
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
```

各ブラウザでWASMによる通常処理とWorker処理を試します。WebGPUアダプターが利用可能な環境ではWebGPU経路も検証します。`images/` に画像がある場合はその画像を使用し、なければ合成レシート画像を使用します。

## 実画像の評価

評価用画像を `images/` に配置してください。画像の取得・利用にあたっては配布元の条件に従ってください。

開発サーバーのURLに `/test/ocr-images.html?provider=wasm` を追加するとWASMで、`?provider=webgpu` ではWebGPUで推論し、処理時間を比較できます。

Node.jsのCanvas互換実装を使う開発用の評価もできます。

```sh
npm install --no-save --package-lock=false @napi-rs/canvas
node test/ocr-images.mjs
node test/reparse-images.mjs
node test/ocr-images.mjs 5 --preprocess
node test/worker-inference.mjs
```

公式注釈を `data/annotations.json` に用意すると以下でOCR結果を評価できます。

```sh
node test/evaluate-annotations.mjs
```

明細評価は注釈行から自動復元した正解に基づく暫定指標です。画像・注釈・OCR結果は `images/`、`data/`、`results/` に保存し、Gitおよびnpm配布対象から除外しています。

## 公開準備

[PUBLISHING.md](https://github.com/LimeIvy/shopping-receipt-parser/blob/main/PUBLISHING.md) の手順でパッケージを確認してください。
