// Builds the site: site/ becomes dist/. It needs Node and nothing else.
//
// Every page becomes one file that holds its own stylesheet and scripts, so a page can never meet the styles or
// scripts of another deploy, and showing it takes one request. Fonts get a hash of their content in their name and
// are cached for good. Every other file is copied as it is. Nothing is minified: on a slow phone that gained 0.03 s,
// which is not worth a dependency.

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';

const ORIGIN = 'https://leothiemard.com';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'site');
const OUT = join(ROOT, 'dist');

const fail = (message) => { console.error('build: ' + message); process.exit(1); };
const sha256 = (data, encoding) => createHash('sha256').update(data).digest(encoding);
const read = (file) => readFileSync(join(SRC, file), 'utf8');

const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
  .map((entry) => join(entry.parentPath, entry.name).slice(SRC.length + 1).replaceAll('\\', '/'));
const pages = files.filter((file) => file.endsWith('.html'));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
const write = (file, data) => {
  mkdirSync(dirname(join(OUT, file)), { recursive: true });
  writeFileSync(join(OUT, file), data);
};

/* ---------- fonts, and what is copied as it is ---------- */

const fonts = new Map(); // fonts/name.woff2 -> /fonts/name.<hash>.woff2
for (const file of files) {
  const ext = extname(file);
  if (ext === '.woff2') {
    const data = readFileSync(join(SRC, file));
    const to = `${file.slice(0, -ext.length)}.${sha256(data, 'hex').slice(0, 12)}${ext}`;
    write(to, data);
    fonts.set(file, '/' + to);
  } else if (!['.html', '.css', '.js'].includes(ext)) {
    cpSync(join(SRC, file), join(OUT, file));
  }
}

/* ---------- pages ---------- */

// A stylesheet or script, ready to be written into a page. It is trimmed because the HTML checker leaves out
// the blank ends when it works out the hash that the policy below allows, and browsers do not.
const inlined = new Set();
function inline(file, tag) {
  if (!files.includes(file)) fail(`a page asks for ${file}, which is not in site/`);
  const text = read(file).trim();
  if (text.toLowerCase().includes('</' + tag)) fail(`${file} contains "</${tag}", which would end the <${tag}> it is written into`);
  inlined.add(file);
  return `<${tag}>${text}</${tag}>`;
}

// Pages are served without ".html" (cleanUrls in vercel.json), so links to them are written that way too.
const linked = pages.map((file) => basename(file, '.html')).filter((name) => name !== 'index' && name !== '404');

// What a page shows when its address is shared. The words are the page's own.
const description = /<meta name="description" content="([^"]*)">/.exec(read('index.html'))?.[1] ?? fail('index.html has no description');
// Apps keep a picture by its address, so the address changes when the picture does.
const picture = `${ORIGIN}/og.png?v=${sha256(readFileSync(join(SRC, 'og.png')), 'hex').slice(0, 12)}`;
function preview(html, address) {
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? fail(`${address} has no title`);
  return [
    `<link rel="canonical" href="${ORIGIN}${address}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:url" content="${ORIGIN}${address}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:image" content="${picture}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n') + '\n';
}

// Only what the page itself holds may run or be applied: each inline script and style is allowed by its hash.
function policy(html) {
  const hashes = (tag) => {
    const found = [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => `'sha256-${sha256(m[1], 'base64')}'`);
    return [...new Set(found)].join(' ') || "'none'";
  };
  return [
    "default-src 'none'",
    'script-src ' + hashes('script'),
    'style-src ' + hashes('style'),
    "font-src 'self'",
    // only a page whose script asks the site's own server for something may do so
    ...(html.includes("fetch('/api/") ? ["connect-src 'self'"] : []),
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

for (const page of pages) {
  let html = read(page);

  html = html.replace(/<link rel="stylesheet" href="([^"?#]+)(?:\?[^"]*)?">/g, (_, file) => inline(file, 'style'));
  html = html.replace(/<script src="([^"?#]+)(?:\?[^"]*)?"><\/script>/g, (_, file) => inline(file, 'script'));
  if (/<script[^>]+src=|rel="stylesheet"/.test(html)) fail(`${page} still loads a script or a stylesheet from a file`);

  html = html.replace(/(?<=["'(])fonts\/[\w-]+\.woff2/g, (file) => fonts.get(file) ?? fail(`${page} asks for ${file}, which is not in site/`));
  html = html.replace(/\b([\w-]+)\.html\b/g, (whole, name) => (linked.includes(name) ? name : whole));
  // the icon is written out in the page itself; an address may hold no spaces
  html = html.replace(/href="data:[^"]+"/g, (icon) => icon.replaceAll(' ', '%20'));

  if (page !== '404.html' && page !== 'review.html') { // nobody shares those
    const address = page === 'index.html' ? '/' : '/' + page.slice(0, -'.html'.length);
    html = html.replace('</head>', () => preview(html, address) + '</head>');
  }

  const charset = '<meta charset="utf-8">\n';
  if (!html.includes(charset)) fail(`${page} has no ${charset.trim()} to put the content security policy after`);
  html = html.replace(charset, () => `${charset}<meta http-equiv="Content-Security-Policy" content="${policy(html)}">\n`);

  write(page, html);
}

for (const file of files) {
  if (['.css', '.js'].includes(extname(file)) && !inlined.has(file)) fail(`no page uses ${file}`);
}

/* ---------- what was made ---------- */

const made = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name))
  .sort();
for (const file of made) {
  const data = readFileSync(file);
  const size = (n) => (n / 1024).toFixed(1).padStart(6) + ' kB';
  const sent = file.endsWith('.html') ? `  ${size(brotliCompressSync(data).length)} compressed` : '';
  console.log(`${file.slice(OUT.length + 1).padEnd(44)}${size(data.length)}${sent}`);
}
