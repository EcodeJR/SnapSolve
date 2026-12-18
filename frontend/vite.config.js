import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-shell',
      generateBundle(_, bundle) {
        const buildId = createHash('sha256')
          .update(Object.keys(bundle).sort().join('|'))
          .digest('hex')
          .slice(0, 12);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8').replace(
            '__BUILD_ID__',
            buildId,
          ),
        });
      },
    },
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  build: {
    manifest: 'asset-manifest.json',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            /node_modules\/(katex|react-markdown|remark-|rehype-|micromark|mdast|hast|unist)/.test(
              id.replaceAll('\\', '/'),
            )
          )
            return 'study-renderer';
        },
      },
    },
  },
});
