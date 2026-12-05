import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * De Schoolwijs-speler levert de SDK en zijn stijl op vaste paden. De tags komen helemaal op het einde
 * (order 'post'), zodat Vite ze niet probeert te bundelen. Zonder speler laden ze niet, en werkt alles gewoon.
 */
function sdkTags(): Plugin {
  return {
    name: 'schoolwijs-sdk-tags',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace('<head>', '<head>\n  <script src="/_sdk/v1.js"></script><link rel="stylesheet" href="/_sdk/v1/theme.css">'),
    },
  };
}

// Eén zelfstandige index.html, ook te openen via file://.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), sdkTags()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5200 },
});
