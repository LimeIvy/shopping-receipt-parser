import { createLocalParser } from './local-parser.js';

let parser;
const controllers = new Map();
const errorData = error => ({ name: error?.name || 'Error', message: error?.message || String(error) });

globalThis.onmessage = async ({ data }) => {
  if (data.type === 'initialize') {
    try {
      parser = createLocalParser({
        ...data.options,
        onProgress: value => postMessage({ type: 'progress', value }),
        onDownloadProgress: value => postMessage({ type: 'download', value })
      });
      postMessage({ type: 'initialized' });
    } catch (error) {
      postMessage({ type: 'initializationError', error: errorData(error) });
    }
    return;
  }
  if (data.type === 'cancel') {
    controllers.get(data.id)?.abort();
    return;
  }
  if (data.type !== 'call') return;
  const { id, method, args } = data;
  const controller = new AbortController();
  controllers.set(id, controller);
  const signal = controller.signal;
  try {
    if (!parser) throw new Error('OCR worker is not initialized');
    let value;
    switch (method) {
      case 'ready': value = await parser.ready({ signal }); break;
      case 'parse': value = await parser.parse(args[0], { ...args[1], signal }); break;
      case 'parseDetailed': value = await parser.parseDetailed(args[0], { signal }); break;
      case 'dispose': value = await parser.dispose(); break;
      default: throw new Error('Unknown OCR worker method');
    }
    postMessage({ id, value });
  } catch (error) {
    postMessage({ id, error: errorData(error) });
  } finally {
    controllers.delete(id);
  }
};
