// Local preview: shows README.md in light and dark at GitHub's README width (886px).
// Run: npm run preview  ->  http://localhost:4173
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const md = await fs.readFile(path.join(root, 'README.md'), 'utf8');
const body = md.replace(/<!--.*?-->/gs, '');
const frame = (mode) => {
  const dark = mode === 'dark';
  // Resolve <picture> the way GitHub does for each colour scheme.
  const html = body.replace(/<picture><source[^>]*srcset="([^"]+)"><img src="([^"]+)"([^>]*)><\/picture>/g, (_, d, l, rest) => `<img src="/${dark ? d : l}"${rest}>`);
  return `<section class="${mode}"><h2>${mode} mode</h2><article>${html.split('\n\n').map((p) => `<p>${p}</p>`).join('')}</article></section>`;
};
const page = `<!doctype html><meta charset="utf-8"><title>Profile preview</title>
<style>
body{margin:0;font:14px system-ui;background:#888;display:flex;flex-wrap:wrap;justify-content:center;gap:0}
section{padding:16px 24px 48px}section.light{background:#fff;color:#1f2328}section.dark{background:#0d1117;color:#e6edf3}
h2{margin:0 0 12px;font-size:13px;opacity:.6;text-transform:uppercase;letter-spacing:.08em}
article{width:886px;line-height:0}article p{margin:0 0 16px;line-height:0;display:block;font-size:0}article img{vertical-align:top}
</style>${frame('light')}${frame('dark')}`;
const types = { '.svg': 'image/svg+xml', '.html': 'text/html', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/' || url === '/index.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(page); }
  const file = path.join(root, url);
  if (!file.startsWith(path.join(root, 'profile', 'cards'))) { res.writeHead(404); return res.end('not found'); }
  try { const b = await fs.readFile(file); res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('not found'); }
}).listen(4173, () => console.log('Preview: http://localhost:4173'));
