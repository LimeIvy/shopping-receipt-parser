import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceiptParser } from '../src/index.js';
import { createCore } from '../src/core.js';

test('worker forwards operations, progress and cancellation, and terminates', async () => {
  const sent = [];
  const events = [];
  let terminated = false;
  const fake = {
    postMessage(message) {
      sent.push(message);
      if (message.method === 'ready' || message.method === 'dispose') {
        queueMicrotask(() => this.onmessage({ data: { id: message.id } }));
      }
    },
    terminate() { terminated = true; }
  };
  const parser = createReceiptParser({ workerFactory: () => fake, onProgress: message => events.push(message) });
  await parser.ready();
  fake.onmessage({ data: { type: 'progress', value: 'ready' } });
  const controller = new AbortController();
  const pending = parser.parseDetailed(new Blob(['image']), { signal: controller.signal });
  assert.equal(sent.at(-1).method, 'parseDetailed');
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(sent.at(-1).type, 'cancel');
  const parse = parser.parse(new Blob(['image']), { format: 'csv' });
  fake.onmessage({ data: { id: sent.at(-1).id, value: 'csv' } });
  assert.equal(await parse, 'csv');
  await parser.dispose();
  assert.ok(terminated);
  assert.deepEqual(events, ['ready']);
  await assert.rejects(parser.ready(), /disposed/);
});

test('cancelled local operation never starts decoding and parser can retry', async () => {
  let decoded = 0;
  const parser = createCore({
    init: async () => ({ recognize: async () => ({ text: '' }), close: async () => {} }),
    toCanvas: async () => { decoded++; return { width: 1, height: 1 }; }
  });
  const controller = new AbortController();
  const pending = parser.parse('image', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(decoded, 0);
  await parser.parse('image');
  assert.equal(decoded, 1);
  await parser.dispose();
});
