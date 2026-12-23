// Draws the three pictures the site serves besides its pages: favicon.ico and apple-touch-icon.png from the
// icon written in the head of the pages, and og.png, shown where the address is shared, from the drawing the home
// page shows without scripts. The results are kept in site/. Run it again only when one of the two drawings
// changes: node scripts/images.mjs (it needs the Chromium that the browser tests use).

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
const still = /<noscript>\s*(<svg[\s\S]*?<\/svg>)\s*<\/noscript>/.exec(home)[1];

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

writeFileSync(join(SRC, 'og.png'), await draw(1200, 630, `
  <style>
    body { height: 100vh; display: grid; place-items: center; }
    svg { width: 620px; fill: ${coal}; }
    circle { stroke: ${coal}; }
    .a { fill: ${accent}; }
  </style>
  ${still}`, paper));

await browser.close();
