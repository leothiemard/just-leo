// Checks a build without a browser: every address a page uses leads to a file, nothing is loaded from
// another site, scripts ask only this site's own server, and the pages stay small. It runs after the build, also on Vercel, where a failure stops the deploy.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';

const ORIGIN = 'https://leothiemard.com';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

// Compressed sizes in bytes. A first visit is the home page and the fonts it asks for.
const BUDGET = { 'index.html': 20_000, 'gallery.html': 14_000, 'review.html': 14_000, '404.html': 6_000, 'first visit': 60_000 };

const problems = [];
const isFile = (file) => existsSync(file) && statSync(file).isFile();
// An address on this site leads to a file, with or without ".html".
const served = (path) => [path, path + '.html', join(path, 'index.html')].some((p) => isFile(join(OUT, p)));
const compressed = (file) => brotliCompressSync(readFileSync(join(OUT, file))).length;

const pages = readdirSync(OUT).filter((file) => file.endsWith('.html'));
if (!pages.includes('index.html') || !pages.includes('404.html')) problems.push('dist/ has no index.html or no 404.html: run the build first');

for (const page of pages) {
  const html = readFileSync(join(OUT, page), 'utf8');
  const at = new URL(page === 'index.html' ? '/' : '/' + page.slice(0, -'.html'.length), ORIGIN);

  // Links someone may follow to another site are fine. Anything else with an address is something the page uses.
  const followed = new Set([...html.matchAll(/<a\s[^>]*href="(https:\/\/[^"]+)"/g)].map((m) => m[1]));
  const used = [
    ...[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/\scontent="(https?:[^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]),
  ].filter((address) => !address.startsWith('data:') && !followed.has(address));

  for (const address of used) {
    // the 404 page is shown at any address, so its own must not depend on where it is
    if (page === '404.html' && !/^(\/|https?:)/.test(address)) { problems.push(`${page}: "${address}" must start with /`); continue; }
    const url = new URL(address, at);
    if (url.origin !== ORIGIN) problems.push(`${page}: uses ${address}, which is on another site`);
    else if (!served(decodeURIComponent(url.pathname))) problems.push(`${page}: "${address}" leads to no file`);
  }

  // Scripts have other ways to reach a server. The site uses one: fetch, with an address under its own /api.
  for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    const call = /\b(fetch(?!\('\/api\/)|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b|\bimport\s*\(/.exec(script);
    if (call) problems.push(`${page}: a script uses ${call[0]}`);
    for (const [address] of script.matchAll(/https?:\/\/[^\s"'`)]+/g)) problems.push(`${page}: a script names ${address}`);
  }

  if (!html.includes('http-equiv="Content-Security-Policy"')) problems.push(`${page}: has no content security policy`);
}

const sizes = Object.fromEntries(pages.map((page) => [page, compressed(page)]));
const preloaded = [...readFileSync(join(OUT, 'index.html'), 'utf8').matchAll(/<link rel="preload" href="([^"]+)"/g)].map((m) => m[1]);
sizes['first visit'] = sizes['index.html'] + preloaded.reduce((sum, file) => sum + (isFile(join(OUT, file)) ? statSync(join(OUT, file)).size : 0), 0);
for (const [name, most] of Object.entries(BUDGET)) {
  if (sizes[name] > most) problems.push(`${name}: ${sizes[name]} bytes compressed, more than the ${most} it may be`);
}

if (problems.length) {
  console.error(problems.map((p) => 'check: ' + p).join('\n'));
  process.exit(1);
}
console.log(`check: ${pages.length} pages, every address leads to a file, nothing from another site, first visit ${(sizes['first visit'] / 1024).toFixed(1)} kB`);
