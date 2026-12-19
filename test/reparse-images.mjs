// Re-evaluate recorded OCR text without downloading models or repeating inference.
import { readFile, writeFile } from 'node:fs/promises';
import { extractReceiptDetailed } from '../src/structured.js';

const records = JSON.parse(await readFile('results/ocr-images.json', 'utf8'));
const original = records.filter(record => !record.error);
const updated = original.map(record => ({ ...record, ...extractReceiptDetailed(record.text,record.blocks) }));

function coverage(records) {
  return {
    storeName: records.filter(record => record.receipt.storeName !== null).length,
    date: records.filter(record => record.receipt.date !== null).length,
    total: records.filter(record => record.receipt.total !== null).length,
    items: records.filter(record => record.receipt.items.length > 0).length
  };
}

const summary = {
  images: records.length,
  successfulInference: original.length,
  failedInference: records.length - original.length,
  averageInferenceMs: original.length ? Math.round(original.reduce((sum, record) => sum + record.ms, 0) / original.length) : null,
  originalCoverage: coverage(original),
  updatedCoverage: coverage(updated)
};

const categories = new Map();
for (const record of records) {
  const category = record.filename.split('_')[1] ?? 'other';
  if (!categories.has(category)) categories.set(category, []);
  categories.get(category).push(record);
}
summary.byCategory = Object.fromEntries([...categories].map(([category, rows]) => {
  const successful = rows.filter(record => !record.error);
  const reparsed = successful.map(record => ({ receipt: extractReceiptDetailed(record.text,record.blocks).receipt }));
  return [category, { images: rows.length, successfulInference: successful.length, ...coverage(reparsed) }];
}));

await writeFile('results/ocr-reparsed.json', JSON.stringify(updated, null, 2));
await writeFile('results/ocr-comparison.json', JSON.stringify(summary, null, 2));
console.log(summary);

