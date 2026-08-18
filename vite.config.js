import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/ollama': {
        target: 'http://localhost:11434',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ollama/, ''),
        // Required for streaming responses
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req, res) => {
            // Keep-Alive for streaming
            proxyReq.setHeader('Connection', 'keep-alive');
          });
        }
      }
    }
  }
});
