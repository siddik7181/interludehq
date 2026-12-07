import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@dicebear')) return 'vendor-avatars';
          if (id.includes('/motion/') || id.includes('/motion-dom/') || id.includes('/motion-utils/') || id.includes('framer-motion')) {
            return 'vendor-motion';
          }
          if (id.includes('@dnd-kit')) return 'vendor-dnd';
          if (
            id.includes('/yjs/') ||
            id.includes('y-indexeddb') ||
            id.includes('y-protocols') ||
            id.includes('/lib0/')
          ) {
            return 'vendor-sync';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/ws': {
        target: 'ws://127.0.0.1:8787',
        ws: true,
      },
    },
  },
});
