import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// De mockup: één zelfstandige index.html, ook te openen via file:// of als artifact.
export default defineConfig({
  root: 'mockup',
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: '../dist-mockup', emptyOutDir: true },
  server: { port: 5199 },
});
