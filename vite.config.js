import { defineConfig } from 'vite';
import { readdir } from 'node:fs/promises';

export default defineConfig({
  plugins: [{
    name: 'local-receipt-example',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = new URL(request.url, 'http://localhost').pathname;
        if (pathname === '/') {
          response.writeHead(302, { Location: '/example/' });
          response.end();
          return;
        }
        if (pathname !== '/api/test-images') return next();
        try {
          const entries = await readdir(new URL('./images/', import.meta.url), { withFileTypes: true });
          const filenames = entries.filter(entry => entry.isFile() && /\.(jpe?g|png)$/i.test(entry.name)).map(entry => entry.name).sort();
          response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          response.end(JSON.stringify(filenames));
        } catch (error) {
          response.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'application/json; charset=utf-8' });
          response.end(JSON.stringify({ error: '評価画像フォルダを読み込めません' }));
        }
      });
    }
  }],
  optimizeDeps: { exclude: ['onnxruntime-web/wasm', 'onnxruntime-web/webgpu'] },
  worker: { format: 'es' }
});
