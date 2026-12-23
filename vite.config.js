import { defineConfig } from 'vite';

export default defineConfig({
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
