import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Every build gets a version. It's baked into the app, written to /version.json and stamped into sw.js
// (a changed sw.js byte = the browser installs the new service worker).
const VERSION = process.env.APP_VERSION || new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);

const versionPlugin = {
  name: 'app-version',
  apply: 'build',
  writeBundle(opts) {
    const out = opts.dir || 'dist';
    fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ version: VERSION }));
    const sw = path.join(out, 'sw.js');
    if (fs.existsSync(sw)) fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replaceAll('__VERSION__', VERSION));
    // GitHub Pages: unknown paths serve 404.html → make it the app too (deep links like /remind)
    fs.copyFileSync(path.join(out, 'index.html'), path.join(out, '404.html'));
    fs.writeFileSync(path.join(out, '.nojekyll'), '');
  },
};

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  plugins: [versionPlugin],
  server: { host: true, port: 5173 },
  build: { target: 'es2020' },
});
