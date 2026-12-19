// Exercises the worker message protocol and real OCR via Node worker_threads.
// Browser-specific behavior is covered separately by browser-compat.mjs.
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { readFile, readdir } from 'node:fs/promises';

if (!isMainThread) {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  globalThis.createImageBitmap = async blob => {
    const image = await loadImage(Buffer.from(await blob.arrayBuffer()));
    image.close = () => {};
    return image;
  };
  globalThis.postMessage = data => parentPort.postMessage(data);
  await import('../src/worker.js');
  parentPort.on('message', data => globalThis.onmessage({ data }));
} else {
  const { createReceiptParser } = await import('../src/index.js');
  const filename = (await readdir('images')).find(name => /\.jpe?g$/i.test(name));
  if (!filename) throw new Error('No receipt image found');
  const parser = createReceiptParser({
    workerFactory() {
      const thread = new Worker(new URL(import.meta.url));
      const wrapper = { postMessage: value => thread.postMessage(value), terminate: () => thread.terminate() };
      thread.on('message', data => wrapper.onmessage?.({ data }));
      thread.on('error', error => wrapper.onerror?.(error));
      thread.on('messageerror', error => wrapper.onmessageerror?.(error));
      return wrapper;
    },
    onDownloadProgress: event => { if (event.loaded === event.total) console.log('Model downloaded:', event.loaded); }
  });
  try {
    const input = new Blob([await readFile(`images/${filename}`)], { type: 'image/jpeg' });
    const result = await parser.parseDetailed(input);
    if (!result.blocks.length) throw new Error('No recognized blocks');
    console.log({ filename, blocks: result.blocks.length, items: result.receipt.items.length });
  } finally {
    await parser.dispose();
  }
}
