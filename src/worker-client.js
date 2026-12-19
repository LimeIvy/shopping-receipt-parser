export function createWorkerParser(options) {
  const { worker, workerFactory, onProgress, onDownloadProgress, ...configuration } = options;
  let instance, nextId = 0, closed = false, closing;
  const requests = new Map();

  function settle(id, error, value) {
    const request = requests.get(id);
    if (!request) return;
    requests.delete(id);
    request.cleanup();
    if (error) request.reject(error);
    else request.resolve(value);
  }

  function fail(error) {
    for (const id of requests.keys()) settle(id, error);
    instance?.terminate();
    instance = undefined;
  }

  function getWorker() {
    if (instance) return instance;
    if (!workerFactory && typeof Worker === 'undefined') throw new Error('Web Worker is unavailable');
    instance = workerFactory ? workerFactory() : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    instance.onmessage = ({ data }) => {
      if (data.type === 'progress' || data.type === 'download') {
        try { (data.type === 'progress' ? onProgress : onDownloadProgress)?.(data.value); } catch {}
      } else if (data.type === 'initialized') {
        return;
      } else if (data.type === 'initializationError') {
        fail(Object.assign(new Error(data.error.message), { name: data.error.name }));
      } else {
        const error = data.error && Object.assign(new Error(data.error.message), { name: data.error.name });
        settle(data.id, error, data.value);
      }
    };
    instance.onerror = event => fail(new Error(event.message || 'OCR worker failed'));
    instance.onmessageerror = () => fail(new Error('OCR worker message could not be decoded'));
    instance.postMessage({ type: 'initialize', options: configuration });
    return instance;
  }

  function call(method, args, signal) {
    if (method !== 'dispose' && closed) return Promise.reject(new Error('ReceiptParser is disposed'));
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const abort = () => {
        instance?.postMessage({ type: 'cancel', id });
        settle(id, signal.reason || new DOMException('Aborted', 'AbortError'));
      };
      requests.set(id, { resolve, reject, cleanup: () => signal?.removeEventListener('abort', abort) });
      signal?.addEventListener('abort', abort, { once: true });
      try { getWorker().postMessage({ type: 'call', id, method, args }); }
      catch (error) { settle(id, error); }
    });
  }

  return {
    ready({ signal } = {}) { return call('ready', [], signal); },
    parse(image, { signal, ...output } = {}) { return call('parse', [image, output], signal); },
    parseDetailed(image, { signal } = {}) { return call('parseDetailed', [image], signal); },
    dispose() {
      if (closing) return closing;
      closed = true;
      closing = (instance ? call('dispose', []) : Promise.resolve()).finally(() => {
        fail(new Error('ReceiptParser is disposed'));
      });
      return closing;
    }
  };
}
