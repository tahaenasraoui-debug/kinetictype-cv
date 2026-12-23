import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Lists the built app files in dist/sw.js so the app works offline after a single visit. */
function precacheServiceWorker(): Plugin {
  let outDir = 'dist';
  const appFiles: string[] = [];
  return {
    name: 'precache-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle(_options, bundle) {
      // Fonts for other scripts are cached when first used; everyone needs the Latin ones
      const isAppFile = (name: string) =>
        /\.(js|css)$/.test(name) || /-latin-\d+-normal.*\.woff2$/.test(name);
      appFiles.push(...Object.keys(bundle).filter(isAppFile).sort());
    },
    closeBundle() {
      if (appFiles.length === 0) return; // the build failed earlier; let that error show
      const swPath = resolve(outDir, 'sw.js');
      const source = readFileSync(swPath, 'utf8');
      const indexHtml = readFileSync(resolve(outDir, 'index.html'), 'utf8');
      const files = ['./', './index.html', './manifest.webmanifest', './favicon.svg'];
      files.push(...appFiles.map((name) => `./${name}`));
      const version = createHash('sha256')
        .update(source + indexHtml + files.join())
        .digest('hex')
        .slice(0, 12);
      const output = source
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace("['__PRECACHE__']", JSON.stringify(files, null, 2));
      if (output.includes('__VERSION__') || output.includes('__PRECACHE__')) {
        throw new Error('public/sw.js is missing its __VERSION__ or __PRECACHE__ placeholder');
      }
      writeFileSync(swPath, output);
    },
  };
}

export default defineConfig({
  base: '/kinetictype-cv/',
  plugins: [react(), tailwindcss(), precacheServiceWorker()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /\/node_modules\/(react|react-dom|lucide-react)\//,
              priority: 20,
            },
            {
              name: 'data-banks',
              test: /\/src\/utils\/(languageWords|openSourceBooks|regionalLayouts)\.ts/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/v1': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
