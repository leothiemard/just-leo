// Serves dist/ the way production does: addresses without ".html", the headers from vercel.json, the 404 page, and
// what is under /api. What visitors push is kept in memory until the server stops, and "preview" opens /review; with
// the variables of a database in the environment it is kept there, under a prefix of its own.
// For looking at a build and for the browser tests. To work on the site, any static file server on site/ will do.

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answers } from '../server/answers.js';
import { memory } from '../server/memory.js';
import { redis } from '../server/redis.js';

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

const { KV_REST_API_URL, KV_REST_API_TOKEN, REVIEW_KEY = 'preview' } = process.env;
const api = answers({
  run: KV_REST_API_URL ? redis(KV_REST_API_URL, KV_REST_API_TOKEN) : memory(),
  prefix: 'local',
  secret: 'local',
  reviewKey: REVIEW_KEY,
});
// From Node's request to a function's, and from its answer back. The shared cache is Vercel's, so it is left out.
async function call(answer, req, res, head) {
  const body = req.method === 'POST' ? await new Response(req).text() : undefined;
  const said = await answer(new Request(new URL(req.url, 'http://localhost'), { method: req.method, headers: req.headers, body }));
  res.writeHead(said.status, { ...head, ...Object.fromEntries(said.headers) });
  res.end(await said.text());
}

const isFile = (file) => existsSync(file) && statSync(file).isFile();

createServer(async (req, res) => {
  let url, path;
  try {
    url = new URL(req.url, 'http://localhost');
    path = normalize(decodeURIComponent(url.pathname));
  } catch { // such as /%
    res.writeHead(400).end();
    return;
  }
  const head = headersFor(path);

  const answer = api[path.replace(/^\/api\//, '')]?.[req.method];
  if (path.startsWith('/api/') && answer) {
    await call(answer, req, res, head).catch(() => res.destroy()); // such as a visitor who left halfway
    return;
  }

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
