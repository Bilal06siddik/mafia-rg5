import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version) },
  worker: { format: 'es' },
  server: {
    host: 'localhost', // development only; friends join through `npm run play` on port 3001
    proxy: {
      '/socket.io': {
        target: 'http://127.0.0.1:3001',
        ws: true,
        changeOrigin: true
      }
    }
  }
});
