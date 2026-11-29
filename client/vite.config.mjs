import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';

export default {
  cacheDir: '.vite-cache',
  plugins: [
    react(),
    visualizer({
      brotliSize: true,
      filename: 'dist/bundle-analysis.html',
      gzipSize: true,
      open: false,
      template: 'treemap',
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setupTests.js',
  },
};
