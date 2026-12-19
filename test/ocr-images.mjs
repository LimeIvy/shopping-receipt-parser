// Local dataset validation: npm install --no-save --package-lock=false @napi-rs/canvas
// node test/ocr-images.mjs [limit]
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createReceiptParser } from '../src/index.js';

globalThis.document = { createElement: () => createCanvas(1, 1) };
globalThis.createImageBitmap = async blob => {
  const image = await loadImage(Buffer.from(await blob.arrayBuffer()));
  image.close = () => {};
  return image;
};
const limit = Number(process.argv[2] ?? 100);
const preprocess = process.argv.includes('--preprocess');
const suffix = preprocess ? '-preprocessed' : '';
const filenames = (await readdir('images')).filter(name => /\.(?:jpe?g|png)$/i.test(name)).sort().slice(0, limit);
await mkdir('results', { recursive: true });
const results = [];
const parser = createReceiptParser({
  preprocess: preprocess ? { crop: true, perspective: true, deskew: true, contrast: true, tileAspectRatio: 3 } : undefined,
  onProgress: message => { if (!message.includes('認識中')) console.log(message); }
});
try {
  await parser.ready();
  for (const filename of filenames) {
    const start = performance.now();
    try {
      const image = new Blob([await readFile(`images/${filename}`)], { type: 'image/jpeg' });
      const detail = await parser.parseDetailed(image);
      results.push({ filename, ms: Math.round(performance.now() - start), ...detail });
      console.log(`${results.length}/${filenames.length}: ${filename} (${results.at(-1).ms}ms, ${detail.blocks.length} blocks)`);
    } catch (error) {
      results.push({ filename, error: String(error) });
      console.error(filename, error);
    }
    await writeFile(`results/ocr-images${suffix}.json`, JSON.stringify(results, null, 2));
  }
} finally {
  await parser.dispose();
}
const success = results.filter(result => !result.error);
const summary = {
  images: results.length,
  success: success.length,
  failed: results.length - success.length,
  storeNameDetected: success.filter(result => result.receipt.storeName !== null).length,
  dateDetected: success.filter(result => result.receipt.date !== null).length,
  totalDetected: success.filter(result => result.receipt.total !== null).length,
  itemsDetected: success.filter(result => result.receipt.items.length > 0).length
};
await writeFile(`results/ocr-summary${suffix}.json`, JSON.stringify(summary, null, 2));
console.log(summary);
