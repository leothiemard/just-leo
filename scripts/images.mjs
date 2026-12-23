// Draws the pictures that are kept in the repository. From the icon written in the head of the pages: favicon.ico,
// apple-touch-icon.png, and .github/icon.svg for the README. And og.png, shown where the address is shared, from four
// things the parts can be and four plain shapes. Run it again only when the icon or one of those things changes:
// node scripts/images.mjs (it needs the Chromium that the browser tests use).

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const home = readFileSync(join(SRC, 'index.html'), 'utf8');
const css = readFileSync(join(SRC, 'style.css'), 'utf8');

const colour = (name) => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)[1];
const [paper, coal, accent] = ['paper', 'coal', 'accent'].map(colour);
const icon = decodeURIComponent(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)">/.exec(home)[1]);

writeFileSync(join(SRC, '..', '.github', 'icon.svg'), icon + '\n');

const browser = await chromium.launch();
async function draw(width, height, body, background) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>* { margin: 0 } html { background: ${background ?? 'transparent'} } svg { display: block }</style>${body}`);
  const png = await page.screenshot({ omitBackground: !background });
  await page.close();
  return png;
}
const sized = (svg, size) => svg.replace('<svg ', `<svg width="${size}" height="${size}" `);

// An .ico file is a short table of contents followed by the pictures, here as PNG.
const sizes = [16, 32, 48];
const pictures = [];
for (const size of sizes) pictures.push(await draw(size, size, sized(icon, size)));
const contents = Buffer.alloc(6 + 16 * sizes.length);
contents.writeUInt16LE(1, 2);
contents.writeUInt16LE(sizes.length, 4);
let offset = contents.length;
sizes.forEach((size, i) => {
  const at = 6 + 16 * i;
  contents.writeUInt8(size, at);
  contents.writeUInt8(size, at + 1);
  contents.writeUInt16LE(1, at + 4);
  contents.writeUInt16LE(32, at + 6);
  contents.writeUInt32LE(pictures[i].length, at + 8);
  contents.writeUInt32LE(offset, at + 12);
  offset += pictures[i].length;
});
writeFileSync(join(SRC, 'favicon.ico'), Buffer.concat([contents, ...pictures]));

// A phone cuts the corners of this one itself, so the paper goes to the edge.
writeFileSync(join(SRC, 'apple-touch-icon.png'), await draw(180, 180, sized(icon, 180), paper));

// Half of the sheet shows things the parts can be, the other half shapes made of nothing but bars and rings. Some
// apps cut the picture to a square: that leaves the four cells in the middle whole, two of each kind.
const [WIDTH, HEIGHT] = [1200, 630];
const [W, H] = [WIDTH / 4, HEIGHT / 2]; // one cell
const T = H / 5; // as thick as a bar is in a ring as high as the cell

const block = (w, h, [x, y, turn = 0]) => {
  const [c, s] = [Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180)];
  return `M${[[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => `${x + (a * c - b * s) / 2} ${y + (a * s + b * c) / 2}`).join('L')}z`;
};
const disc = (r, x, y) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const ring = (r, thick, x, y) => disc(r, x, y) + disc(r - thick, x, y);
const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
// even-odd: where two parts overlap they cancel out, as on the page
const ink = (d, fill) => `<path fill-rule="evenodd" fill="${fill}" d="${d}"/>`;

const parts = await browser.newPage();
for (const file of ['shape.js', 'parts.js']) await parts.addScriptTag({ path: join(SRC, file) });
async function thing(id) {
  const found = await parts.evaluate((wanted) => { const f = GEO.find(wanted); return f && { p: f.p, b: GEO.bounds(f.p) }; }, id);
  if (!found) throw new Error(`no thing in site/parts.js has the id ${id}`);
  const { p, b } = found;
  const middle = `translate(${W / 2} ${H / 2}) scale(${0.7 * Math.min(W / b.w, H / b.h)}) translate(${-(b.x0 + b.x1) / 2} ${-(b.y0 + b.y1) / 2})`;
  const black = p.slice(0, 6).map((bar) => block(4, 1, bar)).join('') + ring(2.5, 1, p[6][0], p[6][1]);
  return `<g transform="${middle}">${ink(black, coal)}<path fill="${accent}" d="${block(2.1, 0.8, p[7])}"/></g>`;
}
const shape = (ground, fill, d) => `<rect width="${W}" height="${H}" fill="${ground}"/>${ink(d, fill)}`;

const cells = [
  await thing('ca54776'), // person
  shape(accent, paper, ring(H / 2, T, W, H / 2) + times(3, (i) => block(W, T, [W / 2, (2 * i + 0.5) * T])) + block(T, H, [1.5 * T, H / 2])),
  await thing('02dc92d'), // bird
  shape(coal, paper, times(3, (i) => ring(H * (3 - i) / 3, H / 6, 0, H) + ring(H * (3 - i) / 3, H / 6, W, 0))),
  shape(coal, paper, ring(240, T, 0, H) + times(8, (i) => {
    const turn = -(i + 0.5) * 90 / 8;
    return block(420, 30, [290 * Math.cos(turn * Math.PI / 180), H + 290 * Math.sin(turn * Math.PI / 180), turn]);
  })),
  await thing('b556606'), // rabbit
  shape(paper, coal, ring(2 * T, T, W / 2, H / 2) + times(5, (i) => `M${i * W / 5} ${H - (i + 1) * T}H${W}v${T}H${i * W / 5}z`)),
  await thing('7d84332'), // house
];
await parts.close();

// each cell is an svg of its own, which cuts off what runs over its edge
writeFileSync(join(SRC, 'og.png'), await draw(WIDTH, HEIGHT, `<svg width="${WIDTH}" height="${HEIGHT}">${
  cells.map((cell, i) => `<svg x="${i % 4 * W}" y="${Math.floor(i / 4) * H}" width="${W}" height="${H}">${cell}</svg>`).join('')
}</svg>`, paper));

await browser.close();
