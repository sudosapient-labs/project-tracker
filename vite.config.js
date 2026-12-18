import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { icons as lucide } from 'lucide';
import { PROJECT_ICONS } from './packages/client/values.js';

/* `virtual:icons` exports only the Lucide icons the source actually names, as inline SVG markup,
   so the bundle carries ~170 icons instead of the full set. Any quoted kebab-case token in src/
   that matches a Lucide icon name is included, plus the project and team icons people pick from
   (PROJECT_ICONS lives in packages/client, outside src/). Each Lucide icon is a list of
   [tag, attributes] children of the 24x24 svg. */
function lucideSubset() {
  const id = 'virtual:icons',
    resolved = '\0' + id;
  const walk = dir =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : /\.js$/.test(e.name) ? [p] : [];
    });
  const pascal = n =>
    n
      .split('-')
      .map(p => p[0].toUpperCase() + p.slice(1))
      .join('');
  return {
    name: 'lucide-subset',
    resolveId: s => (s === id ? resolved : null),
    load(s) {
      if (s !== resolved) return null;
      const text = walk(path.resolve('src'))
        .map(f => fs.readFileSync(f, 'utf8'))
        .join('\n');
      const quoted = [...text.matchAll(/['"`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['"`]/g)].map(m => m[1]);
      const names = [...new Set([...quoted, ...PROJECT_ICONS])].filter(n => lucide[pascal(n)]).sort();
      const out = {};
      for (const n of names) {
        out[n] = lucide[pascal(n)]
          .map(
            ([t, a]) =>
              `<${t} ${Object.entries(a)
                .filter(([k]) => k !== 'key')
                .map(([k, v]) => `${k}="${v}"`)
                .join(' ')}/>`,
          )
          .join('');
      }
      return `export const ICONS = ${JSON.stringify(out)};`;
    },
  };
}

/* index.html's `<!-- boot-loader -->` becomes the brand loader (src/brand/loader.svg), so it shows
   before any script runs. The app imports the same file for its own boot screen. */
function bootLoader() {
  return {
    name: 'boot-loader',
    transformIndexHtml: html => html.replace('<!-- boot-loader -->', fs.readFileSync(path.resolve('src/brand/loader.svg'), 'utf8')),
  };
}

const API = { target: `http://127.0.0.1:${process.env.API_PORT || 8787}`, changeOrigin: false };

export default defineConfig({
  plugins: [lucideSubset(), bootLoader()],
  // In development the API runs separately (pnpm dev starts both); Vite forwards /api to it, and
  // /.well-known (Android's assetlinks.json), which the server answers as in production. A key
  // starting with ^ is a pattern: a plain one would also match /.well-knownx.
  server: { port: 5173, proxy: { '/api': API, '^/\\.well-known(/|$)': API } },
});
