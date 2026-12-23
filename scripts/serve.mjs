// Serves dist/ the way production does: addresses without ".html", the headers from vercel.json, and the 404 page.
// For looking at a build and for the browser tests. To work on the site, any static file server on site/ will do.

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 4173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

// The sources in vercel.json are written so that they mean the same as plain regular expressions.
const { headers: rules } = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
function headersFor(path) {
  const head = { 'Cache-Control': 'public, max-age=0, must-revalidate' };
  for (const { source, headers } of rules) {
    if (new RegExp(`^${source}$`).test(path)) for (const { key, value } of headers) head[key] = value;
  }
  return head;
}

const isFile = (file) => existsSync(file) && statSync(file).isFile();

createServer((req, res) => {
  let url, path;
  try {
    url = new URL(req.url, 'http://localhost');
    path = normalize(decodeURIComponent(url.pathname));
  } catch { // such as /%
    res.writeHead(400).end();
    return;
  }
  const head = headersFor(path);

  // /gallery.html is /gallery, and /index is /
  const clean = path.replace(/\.html$/, '').replace(/\/index$/, '/');
  if (clean !== path) {
    res.writeHead(308, { ...head, Location: encodeURI(clean) + url.search }).end();
    return;
  }

  const found = [join(OUT, path), join(OUT, path + '.html'), join(OUT, path, 'index.html')].find(isFile);
  const file = found ?? join(OUT, '404.html');
  res.writeHead(found ? 200 : 404, { ...head, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
