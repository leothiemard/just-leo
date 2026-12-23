// Measures a first visit on a slow phone: node scripts/measure.mjs [address] [runs]
//
// Chromium with a phone's screen, the processor slowed six times and the "Slow 4G" line of its developer tools
// (1.44 Mbit/s down, 562 ms a round trip). The address is the live site unless another is given. A local preview
// sends its pages uncompressed, so only its processor figures compare.

import { chromium } from '@playwright/test';

const address = process.argv[2] ?? 'https://leothiemard.com/';
const runs = Number(process.argv[3]) || 5;
const WATCH = 26_000; // long enough for the page to build twice by itself

// Runs in the page before anything else does.
function watch() {
  const m = (window.__m = { paint: 0, shift: 0, blocked: 0, fonts: 0, frames: [], work: [] });
  const on = (type, each) => new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({ type, buffered: true });
  on('paint', (e) => { if (e.name === 'first-contentful-paint') m.paint = e.startTime; });
  on('layout-shift', (e) => { if (!e.hadRecentInput) m.shift += e.value; });
  on('longtask', (e) => { m.blocked += Math.max(0, e.duration - 50); });
  document.addEventListener('DOMContentLoaded', () => document.fonts.ready.then(() => { m.fonts = performance.now(); }));
  // how far apart the frames are, and how long the page's own work in a frame takes
  const frame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => frame((t) => { const t0 = performance.now(); fn(t); m.work.push(performance.now() - t0); });
  let last = 0;
  (function beat(t) { if (last) m.frames.push(t - last); last = t; frame(beat); })(0);
}

function read() {
  const m = window.__m, page = performance.getEntriesByType('navigation')[0];
  const files = performance.getEntriesByType('resource');
  const frames = m.frames.slice(10); // the first few belong to the load
  return {
    'first byte, ms': page.responseStart,
    'first paint, ms': m.paint,
    'fonts in, ms': m.fonts,
    'bytes received': page.transferSize + files.reduce((sum, f) => sum + f.transferSize, 0),
    'requests': 1 + files.length,
    'layout shift': m.shift,
    'blocked, ms': m.blocked,
    'frames': frames.length,
    'frames over 20 ms': frames.filter((f) => f > 20).length,
    'longest frame, ms': Math.max(...frames),
    'work in a frame, ms': m.work.reduce((sum, v) => sum + v, 0) / (m.work.length || 1),
  };
}

const browser = await chromium.launch();
const results = [];
for (let i = 0; i < runs; i++) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const tools = await context.newCDPSession(page);
  await tools.send('Network.enable');
  await tools.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 180_000, uploadThroughput: 84_375 });
  await tools.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.addInitScript(watch);
  await page.goto(address, { waitUntil: 'load', timeout: 120_000 });
  await page.waitForTimeout(WATCH);
  results.push(await page.evaluate(read));
  await context.close();
}
await browser.close();

const show = (v) => (v < 10 && !Number.isInteger(v) ? v.toFixed(2) : String(Math.round(v)));
console.log(`${address}: ${runs} first visits, the middle one and the range`);
for (const name of Object.keys(results[0])) {
  const all = results.map((r) => r[name]).sort((a, b) => a - b);
  console.log(`${name.padEnd(20)} ${show(all[Math.floor(all.length / 2)]).padStart(7)}   ${show(all[0])} to ${show(all.at(-1))}`);
}
