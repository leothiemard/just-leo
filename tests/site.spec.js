// What the site has to keep doing, in a desktop Chromium and a phone-sized WebKit.
// Every test also fails on an error in the console, on a file that does not load,
// and on any request that leaves the site. What visitors pushed is left out of the gallery, except in the tests about it.

import { test as base, expect } from '@playwright/test';
import '../site/shape.js';

const ID = /^[0-9a-f]{7}$/;

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const wrong = [];
    const site = new URL(baseURL).origin;
    page.on('pageerror', (error) => wrong.push('error: ' + error.message));
    page.on('console', (message) => {
      // a file that does not load is reported below, with its address
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) wrong.push('console: ' + message.text());
    });
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith('data:') && new URL(url).origin !== site) wrong.push('request to another site: ' + url);
    });
    page.on('response', (response) => {
      if (response.status() >= 400 && response.request().resourceType() !== 'document') wrong.push(`${response.status()} ${response.url()}`);
    });
    await page.route('**/api/pieces', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.continue()));
    await use(page);
    expect(wrong).toEqual([]);
  },
});

// With less motion the page builds at once and never by itself, so a test knows what it is looking at.
// The tests of the page building by itself leave the motion on.
const still = (page) => page.emulateMedia({ reducedMotion: 'reduce' });
const parts = (page) => page.locator('#bench button.part');
const id = (page) => page.locator('#id');
const known = (page, shown) => page.evaluate((shown) => [...GEO.THINGS, GEO.NAME].some((thing) => thing.id === shown), shown);

for (const look of ['', '?solid']) {
  test.describe(look ? 'the solid look' : 'the page', () => {
    test('builds a thing out of the parts', async ({ page }) => {
      await still(page);
      await page.goto('/' + look);
      await expect(parts(page)).toHaveCount(await page.evaluate(() => GEO.KINDS.length));
      await expect(id(page)).toHaveText(ID);
      expect(await known(page, await id(page).textContent())).toBe(true);
      await expect(page.locator('#bench')).toHaveClass(look ? /solid/ : /cut/);
    });

    test('builds another when asked', async ({ page }) => {
      await still(page);
      await page.goto('/' + look);
      await expect(id(page)).toHaveText(ID);
      const first = await id(page).textContent();
      await page.getByRole('button', { name: 'build', exact: true }).click();
      await expect(page.locator('#say')).toHaveText(ID);
      const second = await page.locator('#say').textContent();
      expect(second).not.toBe(first);
      expect(await known(page, second)).toBe(true);
      await expect(id(page)).toHaveText(second);
    });

    test('builds in motion too', async ({ page }) => {
      await page.goto('/' + look);
      await page.getByRole('button', { name: 'build', exact: true }).click();
      await expect(page.locator('#say')).toHaveText(ID, { timeout: 15_000 });
      expect(await known(page, await page.locator('#say').textContent())).toBe(true);
    });

    test('shows everything in the gallery', async ({ page }) => {
      await page.goto('/gallery' + look);
      const pictures = page.locator('#wall li:not(.blank)');
      await expect(pictures).toHaveCount(await page.evaluate(() => GEO.THINGS.length + 1));
      for (const label of await pictures.locator('.id').allTextContents()) expect(label).toMatch(ID);
      await expect(page.locator('body')).toHaveClass(look ? /solid/ : /cut/);
    });

    test('keeps what a visitor makes, and opens on it again', async ({ page }) => {
      await still(page);
      await page.goto('/' + look);
      await expect(id(page)).toHaveText(ID);
      const before = await id(page).textContent();

      await page.getByRole('button', { name: 'Bar 1' }).focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowDown');
      await expect(id(page)).not.toHaveText(before);

      // the id on the page is written a moment after a move; the address of the gallery has the one that was kept
      await id(page).click();
      await expect(page).toHaveURL(new RegExp(`/gallery${look.replace('?', '\\?')}#[0-9a-f]{7}$`));
      const made = new URL(page.url()).hash.slice(1);
      expect(made).not.toBe(before);
      const mine = page.locator('#wall li', { has: page.getByRole('button', { name: 'Remove ' + made }) });
      await expect(mine.locator('.id')).toHaveClass(/now/);

      await mine.getByRole('link').click();
      await expect(page).toHaveURL(new RegExp(`/${look.replace('?', '\\?')}$`));
      await expect(id(page)).toHaveText(made);
    });
  });
}

test('a visit opens on the cap, and left alone the page goes on to the name', async ({ page }) => {
  await page.goto('/');
  const [cap, name] = await page.evaluate(() => [GEO.THINGS[0].id, GEO.NAME.id]);
  await expect(id(page)).toHaveText(cap);
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  await expect(id(page)).toHaveText(name, { timeout: 15_000 });
});

test('a new visit opens on the cap again, and a page come back to goes on to something else', async ({ page, context }) => {
  await page.goto('/');
  const cap = await page.evaluate(() => GEO.THINGS[0].id);
  await expect(id(page)).toHaveText(cap);
  await page.goto('/gallery');
  await page.goto('/');
  await expect(id(page)).not.toHaveText(cap);
  await expect(id(page)).toHaveText(ID);
  // another tab of the same browser
  const again = await context.newPage();
  await again.route('**/api/pieces', (route) => route.fulfill({ json: [] }));
  await again.goto('/');
  await expect(again.locator('#id')).toHaveText(cap);
});

test('a press on the page stops the building, and the word that builds hands the page back', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  const standing = await id(page).textContent();
  await page.mouse.click(4, 300);
  await expect(page.locator('html')).toHaveClass(/mine/);
  // longer than the page waits before it builds the next thing
  await page.waitForTimeout(12_000);
  await expect(id(page)).toHaveText(standing);
  await page.getByRole('button', { name: 'build', exact: true }).click();
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  await expect(page.locator('#say')).toHaveText(ID, { timeout: 15_000 });
});

test('a reload starts over, and what a visitor made is in the gallery', async ({ page }) => {
  await page.goto('/');
  const [cap, name] = await page.evaluate(() => [GEO.THINGS[0].id, GEO.NAME.id]);
  await expect(id(page)).toHaveText(cap);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveClass(/mine/);
  // the id is written a moment after a move
  await page.waitForTimeout(300);
  const made = await id(page).textContent();
  expect(made).not.toBe(cap);
  await page.reload();
  await expect(id(page)).toHaveText(cap);
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  await expect(id(page)).toHaveText(name, { timeout: 15_000 });
  await page.goto('/gallery');
  await expect(page.getByRole('button', { name: 'Remove ' + made })).toBeVisible();
});

test('the page stops building by itself when less motion is asked for halfway', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  await still(page);
  await expect(page.locator('html')).toHaveClass(/mine/);
  await expect(page.locator('#bench')).not.toHaveClass(/working/);
  const standing = await id(page).textContent();
  // longer than the page waits before it builds the next thing
  await page.waitForTimeout(12_000);
  await expect(id(page)).toHaveText(standing);
});

test('with less motion too, what a visitor made still stands after a look at the gallery', async ({ page }) => {
  // In Chromium the setting that is emulated is gone by the time a page is left. A visitor's own is not.
  await page.addInitScript(() => {
    const ask = window.matchMedia.bind(window);
    window.matchMedia = (query) => (query.includes('prefers-reduced-motion') ? { matches: true, addEventListener() {} } : ask(query));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await id(page).click();
  await expect(page).toHaveURL(/\/gallery#[0-9a-f]{7}$/);
  const made = new URL(page.url()).hash.slice(1);
  await page.getByRole('link', { name: 'Léo Thiémard' }).click();
  await expect(id(page)).toHaveText(made);
});

test('what a visitor removes from the gallery stays removed', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await id(page).click();
  await page.getByRole('button', { name: /^Remove / }).click();
  await page.getByRole('link', { name: 'Léo Thiémard' }).click();
  await expect(id(page)).toHaveText(ID);
  await page.goto('/gallery');
  await expect(page.locator('#wall li').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);
});

test('the way out of the gallery is in sight wherever it opens', async ({ page }) => {
  await page.goto('/gallery');
  const last = await page.evaluate(() => GEO.NAME.id);
  await page.goto('/');
  await page.goto('/gallery#' + last);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  const home = page.getByRole('link', { name: 'Léo Thiémard' });
  await expect(home).toBeInViewport({ ratio: 1 });
  const close = page.getByRole('link', { name: 'Close' });
  await expect(close).toBeInViewport({ ratio: 1 });
  // a press where it is seen, without scrolling to it first
  const box = await close.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#bench')).toBeVisible();
});

test('the name, the disc and the way out are where the home page has its name, disc and way in', async ({ page }) => {
  // from the edges of the window: a scroll bar may take room on one page only
  const places = (last) => page.evaluate((last) => {
    const wide = window.innerWidth;
    const box = (el) => el.getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(document.querySelector('h1:not(.visually-hidden), .home'));
    const name = box(text), disc = box(document.querySelector('.theme')), link = box(document.querySelector(last));
    return { name: [name.left, name.top], disc: [wide - disc.right, disc.top], link: wide - link.right };
  }, last);
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const home = await places('#id');
  const last = await page.evaluate(() => GEO.NAME.id);
  for (const address of ['/gallery', '/gallery#' + last]) {
    await page.goto('/404');
    await page.goto(address);
    await page.evaluate(() => document.fonts.ready);
    const there = await places('.close');
    for (const [a, b] of [[there.name[0], home.name[0]], [there.name[1], home.name[1]], [there.disc[0], home.disc[0]], [there.disc[1], home.disc[1]], [there.link, home.link]]) {
      expect(Math.abs(a - b), address + ' ' + JSON.stringify([there, home])).toBeLessThan(0.5);
    }
  }
});

test('one place opens the gallery and closes it', async ({ page }) => {
  await still(page);
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  const box = await id(page).boundingBox();
  // either end of the id
  for (const x of [box.x + 2, box.x + box.width - 2]) {
    await page.mouse.click(x, box.y + box.height / 2);
    await expect(page).toHaveURL(/\/gallery#/);
    await page.mouse.click(x, box.y + box.height / 2);
    await expect(page.locator('#bench')).toBeVisible();
    await expect(id(page)).toHaveText(ID);
  }
});

test('a removed picture drops out of its cell, is gone at once, and can be brought back', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await id(page).click();
  const cell = page.locator('#wall li').first();
  const kept = () => page.evaluate(() => GEO.kept().length);
  // how many parts of the picture are at least partly in the cell
  const seen = () => cell.evaluate((li) => {
    const end = li.getBoundingClientRect().bottom;
    return [...li.querySelectorAll('.part')].filter((part) => part.getBoundingClientRect().top < end).length;
  });
  const parts = await seen();
  expect(parts).toBeGreaterThan(0);
  await page.getByRole('button', { name: /^Remove / }).click();
  expect(await kept()).toBe(0);
  await expect.poll(seen).toBe(0);
  await expect(cell.getByText('Undo')).toBeVisible();
  await page.getByRole('button', { name: /^Undo/ }).click();
  expect(await kept()).toBe(1);
  await expect.poll(seen).toBe(parts);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(1);
});

test('the word that builds looks the same whoever has the page, and over a part', async ({ page }) => {
  await page.goto('/');
  const build = page.getByRole('button', { name: 'build', exact: true });
  const look = () => build.evaluate((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.width]; });
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  const before = await look();
  expect(before[0]).not.toBe(before[1]);
  await page.mouse.click(4, 300);
  await expect(page.locator('html')).toHaveClass(/mine/);
  expect(await look()).toEqual(before);
  // blended with what is under it, it would turn over
  expect(await build.evaluate((el) => {
    for (let at = el; at; at = at.parentElement) if (getComputedStyle(at).mixBlendMode !== 'normal') return at.className || at.tagName;
    return null;
  })).toBeNull();
});

test('what a visitor made survives a phone ending the page in the background', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  const made = await id(page).textContent();
  // the page goes to the background, and nothing it does after that counts: what is stored then is all that is left
  const left = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    return [{ ...localStorage }, { ...sessionStorage }];
  });
  await page.goto('/404');
  await page.evaluate(([local, session]) => {
    localStorage.clear();
    sessionStorage.clear();
    Object.assign(localStorage, local);
    Object.assign(sessionStorage, session);
  }, left);
  // a phone loads such a page again as a reload
  await page.addInitScript(() => {
    performance.getEntriesByType = () => [{ type: 'reload' }];
  });
  await page.goto('/');
  await expect(id(page)).toHaveText(made);
  await expect(page.locator('html')).toHaveClass(/mine/);
  await page.goto('/gallery');
  await expect(page.getByRole('button', { name: 'Remove ' + made })).toBeVisible();
});

test('a mouse lying on the first thing does not keep it there', async ({ page }) => {
  await page.goto('/');
  const [cap, name] = await page.evaluate(() => [GEO.THINGS[0].id, GEO.NAME.id]);
  await expect(id(page)).toHaveText(cap);
  const spot = await page.evaluate(() => {
    const [front] = [...document.querySelectorAll('#bench .bar')].map((bar) => bar.getBoundingClientRect()).sort((a, b) => b.right - a.right);
    return [front.x + front.width / 2, front.y + front.height / 2];
  });
  await page.mouse.move(...spot);
  await expect(page.locator('#bench')).toHaveClass(/near/);
  await expect(id(page)).toHaveText(name, { timeout: 18_000 });
});

test('a mouse lying where a part used to be does not stop the building', async ({ page }) => {
  // the cap, and then the name, which leaves the place of the crown free
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  const spot = await page.evaluate(() => {
    const [crown] = [...document.querySelectorAll('#bench .bar')].map((bar) => bar.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    return [crown.x + crown.width / 2, crown.y + crown.height / 2];
  });
  await page.mouse.move(...spot);
  await expect(page.locator('#bench')).toHaveClass(/near/);
  const build = page.getByRole('button', { name: 'build', exact: true });
  await build.focus();
  await page.keyboard.press('Enter');
  const name = await page.evaluate(() => GEO.NAME.id);
  await expect(page.locator('#say')).toHaveText(name, { timeout: 15_000 });
  await expect(page.locator('#bench')).not.toHaveClass(/near/);
  await expect(id(page)).not.toHaveText(name, { timeout: 25_000 });
});

test('a part moved as soon as the page is there stays where it was put', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  // the second visit starts from where the first one stopped, and builds a moment later
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const bar = document.querySelector('#bench .bar');
    if (!bar) return;
    for (const key of ['ArrowRight', 'ArrowDown']) bar.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    window.put = bar.style.transform;
  }));
  await page.goto('/gallery');
  await page.goto('/');
  await page.waitForTimeout(1000);
  const [put, now] = await page.evaluate(() => [window.put, document.querySelector('#bench .bar').style.transform]);
  expect(put).toMatch(/^translate/);
  expect(now).toBe(put);
  await expect(page.locator('html')).toHaveClass(/mine/);
});

test.describe('beside a scroll bar that takes room, as on Windows', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } });

  test('the gallery leaves the same margin on both sides', async ({ page }) => {
    await page.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('::-webkit-scrollbar { width: 15px; }');
      document.adoptedStyleSheets = [sheet];
    });
    await page.goto('/gallery');
    expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth)).toBe(15);
    // how much wider the margin on the right is than the one on the left: only what the columns could not share out
    await expect.poll(() => page.evaluate(() => {
      const wall = document.getElementById('wall').getBoundingClientRect();
      return document.documentElement.clientWidth - wall.right - wall.left;
    })).toBeGreaterThanOrEqual(0);
  });

  test('the scroll bar of the gallery does not move the disc or the way out', async ({ page }) => {
    await page.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('::-webkit-scrollbar { width: 15px; }');
      document.adoptedStyleSheets = [sheet];
    });
    const rights = (...names) => page.evaluate((names) => names.map((name) => document.querySelector(name).getBoundingClientRect().right), names);
    for (const width of [1280, 700]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const home = await rights('.theme', '#id');
      await page.goto('/gallery');
      expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth)).toBe(15);
      const there = await rights('.theme', '.close');
      for (const i of [0, 1]) expect(Math.abs(there[i] - home[i]), `at ${width} px`).toBeLessThan(0.75);
      // and nothing sticks out to the side
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    }
  });

  test('a gallery that needs no scroll bar leaves no room for one', async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.goto('/gallery');
    const [left, right, gutter] = await page.evaluate(() => [
      document.getElementById('home').getBoundingClientRect().left,
      window.innerWidth - document.querySelector('.theme').getBoundingClientRect().right,
      getComputedStyle(document.documentElement).scrollbarGutter,
    ]);
    expect(right).toBe(left);
    // where the bars lie over the page, as on a Mac, the margins cannot show it
    expect(gutter ?? 'auto').toBe('auto');
  });
});

test('the gallery fits its window from the first frame of a resize', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/gallery');
  // this listener comes after the page's own, and before anything is drawn
  await page.evaluate(() => window.addEventListener('resize', () => {
    window.over = document.getElementById('wall').getBoundingClientRect().right - document.documentElement.clientWidth;
  }));
  await page.setViewportSize({ width: 900, height: 800 });
  await expect.poll(() => page.evaluate(() => window.over)).toBeLessThan(0);
});

test('the line about the keys never runs into the sentence or the links', async ({ page }) => {
  await still(page);
  for (const width of [721, 760, 781, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Bar 1' }).focus();
    await page.keyboard.press('ArrowRight');
    const room = await page.evaluate(() => {
      const [line, keys, links] = ['#line', '#keys', '.links'].map((name) => document.querySelector(name).getBoundingClientRect());
      return keys.width ? Math.min(keys.left - line.right, links.left - keys.right) : null;
    });
    if (room !== null) expect(room, `at ${width} px`).toBeGreaterThan(4);
    if (width === 1280) expect(room).not.toBeNull();
  }
});

test('turning the phone leaves what a visitor made of the name', async ({ page }) => {
  await still(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const name = await page.evaluate(() => GEO.NAME.id);
  await page.goto('/gallery');
  await page.goto('/#' + name);
  await expect(id(page)).toHaveText(name);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(id(page)).not.toHaveText(name);
  const made = await id(page).textContent();
  // the gallery opened in another tab: that keeps it, and the page stays
  await page.evaluate(() => {
    window.addEventListener('auxclick', (e) => e.preventDefault());
    document.getElementById('id').dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  await expect(id(page)).toHaveText(made);
});

test('an old address of the gallery still leads there, with its look and its picture', async ({ page, request }) => {
  const answer = await request.get('/gallery.html?solid', { maxRedirects: 0 });
  expect(answer.status()).toBe(308);
  expect(answer.headers().location).toBe('/gallery?solid');

  await page.goto('/gallery.html?solid#0000000');
  await expect(page).toHaveURL(/\/gallery\?solid#0000000$/);
  await expect(page.locator('body')).toHaveClass(/solid/);
});

test('works when nothing can be stored', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  });
  await still(page);
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await page.getByRole('button', { name: 'build', exact: true }).click();
  await expect(page.locator('#say')).toHaveText(ID);
  await id(page).click();
  await expect(page.locator('#wall li:not(.blank)')).toHaveCount(await page.evaluate(() => GEO.THINGS.length + 1));
});

test('light and dark can be chosen when nothing can be stored', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  });
  await still(page);
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Dark mode' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

/* ---------- what visitors push ---------- */

// A piece nobody else has: the tests share one server.
const piece = () => {
  const some = () => Math.round(Math.random() * 1000) / 100;
  return [...Array(8)].map(() => [some(), some(), Math.floor(Math.random() * 180)]);
};
const push = (request, p, headers = {}) => request.post('/api/pieces', { data: { p }, headers });
const review = (request, id, to) => request.post('/api/review', { data: { id, to }, headers: { Authorization: 'Bearer preview' } });
const shown = async (request) => (await (await request.get('/api/pieces')).json()).map((f) => f.id);
// Makes something on the page and opens the gallery on it.
async function make(page) {
  await still(page);
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  for (let i = 0; i < 1 + Math.floor(Math.random() * 5); i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await id(page).click();
  await expect(page).toHaveURL(/\/gallery#[0-9a-f]{7}$/);
  return new URL(page.url()).hash.slice(1);
}

test.describe('pushing', () => {
  test.skip(Boolean(process.env.BASE_URL), 'writes to the server, so only to the preview server');

  test('what a visitor pushes waits, and hangs for everyone once it is merged', async ({ page, browser, request }) => {
    await page.unroute('**/api/pieces');
    const made = await make(page);
    await page.getByRole('button', { name: 'push ' + made }).click();
    await expect(page.locator('#wall li').first().locator('.state')).toHaveText('pushed');
    await expect.poll(() => page.evaluate(() => GEO.kept()[0].sent)).toBe(true);
    expect(await shown(request)).not.toContain(made);
    await page.reload();
    await expect(page.locator('#wall li').first().locator('.state')).toHaveText('pushed');
    await expect(page.getByRole('button', { name: 'push ' + made })).toHaveCount(0);

    // behind the gallery
    await page.goto('/review');
    await page.getByLabel('key').fill('preview');
    await page.getByRole('button', { name: 'open' }).click();
    await page.getByRole('button', { name: 'merge ' + made }).click();
    await expect(page.getByRole('button', { name: 'undo ' + made })).toBeFocused();
    expect(await shown(request)).toContain(made);

    // the maker sees it once, as merged
    await page.goto('/gallery');
    const cells = page.locator('#wall li', { has: page.getByText(made, { exact: true }) });
    await expect(cells).toHaveCount(1);
    await expect(cells.locator('.state')).toHaveText('merged');

    // someone else sees it before the things, and can open the page on it
    const other = await browser.newContext();
    const theirs = await other.newPage();
    await still(theirs);
    await theirs.goto('/gallery');
    const link = theirs.locator('#wall a', { hasText: made });
    await expect(link).toContainText('merged');
    await link.click();
    await expect(theirs.locator('#id')).toHaveText(made);
    await other.close();
  });

  test('what was closed or taken down is not shown, and does not come back by being pushed again', async ({ request }) => {
    const p = piece();
    const { id: closed } = await (await push(request, p)).json();
    expect(closed).toMatch(ID);
    expect((await review(request, closed, 'public')).status()).toBe(200);
    expect(await shown(request)).toContain(closed);
    expect((await review(request, closed, 'refused')).status()).toBe(200);
    expect(await shown(request)).not.toContain(closed);
    expect((await push(request, p)).status()).toBe(202);
    const lists = await (await request.get('/api/review', { headers: { Authorization: 'Bearer preview' } })).json();
    expect([...lists.waiting, ...lists.public].map((f) => f.id)).not.toContain(closed);
  });

  test('a visitor can push so many a day', async ({ request }, { project, retry }) => {
    const from = { 'X-Forwarded-For': `${project.name} ${retry}` };
    const said = [];
    for (let i = 0; i < 25; i++) said.push((await push(request, piece(), from)).status());
    expect(said).toEqual([...Array(24).fill(202), 429]);
  });

  test('a household that changes its address is still one visitor', async ({ request }, { project, retry }) => {
    const home = `2001:db8:${project.name.length}${retry}:ab`;
    const said = [];
    for (let i = 0; i < 25; i++) said.push((await push(request, piece(), { 'X-Forwarded-For': i % 2 ? `${home}${10 + i}::${i}` : `${home}${10 + i}:1:2:3:${i}` })).status());
    expect(said.at(-1)).toBe(429);
    expect((await push(request, piece(), { 'X-Forwarded-For': `2001:db8:${project.name.length}${retry}:cd01::1` })).status()).toBe(202);
  });

  test('a review says where a piece went, and brings it back', async ({ page, request }) => {
    const { id: made } = await (await push(request, piece(), { 'X-Forwarded-For': 'review' + Math.random() })).json();
    await page.goto('/review');
    await page.getByLabel('key').fill('preview');
    await page.keyboard.press('Enter');
    const cell = page.locator('#waiting li', { hasText: made });
    for (const [way, said, gone] of [['merge', 'merged', false], ['close', 'closed', true]]) {
      await cell.getByRole('button', { name: way + ' ' + made }).click();
      await expect(cell.locator('span.state')).toHaveText(said);
      await expect(cell).toHaveClass(gone ? /gone/ : /^(?!.*gone)/);
      expect((await shown(request)).includes(made)).toBe(!gone);
      await cell.getByRole('button', { name: 'undo ' + made }).click();
      await expect(cell.getByRole('button')).toHaveCount(2);
      await expect(cell).not.toHaveClass(/gone/);
      expect(await shown(request)).not.toContain(made);
    }
  });

  test('a push that does not get through can be tried again', async ({ page }) => {
    const made = await make(page);
    await page.route('**/api/pieces', (route) => route.abort());
    await page.getByRole('button', { name: 'push ' + made }).click();
    const again = page.getByRole('button', { name: 'retry ' + made });
    await expect(again).toHaveText('retry');
    await page.unroute('**/api/pieces');
    await again.click();
    await expect.poll(() => page.evaluate(() => GEO.kept()[0].sent)).toBe(true);
  });
});

test('the server takes only pieces, and lets nobody review without the key', async ({ request }) => {
  const far = piece();
  far[0] = [50, 0, 0];
  for (const p of [undefined, 'bar', piece().slice(1), [...piece(), [0, 0, 0]], piece().map(([x, y]) => [x, y, '<b>']), far]) {
    expect((await push(request, p)).status()).toBe(400);
  }
  expect((await request.post('/api/pieces', { data: JSON.stringify({ p: piece() }), headers: { 'Content-Type': 'text/plain' } })).status()).toBe(400);
  for (const headers of [{}, { Authorization: 'Bearer ' }, { Authorization: 'Bearer nope' }]) {
    expect((await request.get('/api/review', { headers })).status()).toBe(401);
    expect((await request.post('/api/review', { headers, data: { id: '0000000', to: 'public' } })).status()).toBe(401);
  }
  expect((await request.get('/api/pieces?new')).status()).toBe(400);
  const list = await (await request.get('/api/pieces')).json();
  for (const f of list) expect(Object.keys(f).sort()).toEqual(['id', 'p']);
});

test('the gallery does not wait for a slow server, and does without one that fails', async ({ page }) => {
  const p = piece();
  let answer;
  const asked = new Promise((resolve) => { answer = resolve; });
  await page.route('**/api/pieces', async (route) => { await asked; await route.fulfill({ json: [{ id: 'abcdef0', p }] }); });
  await page.goto('/gallery');
  const pictures = page.locator('#wall li:not(.blank)');
  const things = await page.evaluate(() => GEO.THINGS.length + 1);
  await expect(pictures).toHaveCount(things);
  answer();
  // late, it hangs last, so nothing moves
  await expect(pictures).toHaveCount(things + 1);
  await expect(pictures.last()).toContainText('abcdef0');

  await page.evaluate(() => localStorage.clear());
  await page.route('**/api/pieces', (route) => route.abort());
  await page.reload();
  await expect(pictures).toHaveCount(things);
});

test('the gallery is found again where it was left, with what others pushed in it', async ({ page }) => {
  const list = [...Array(9)].map(piece).map((p) => ({ id: SHAPE.hash(p), p }));
  await page.route('**/api/pieces', async (route) => { await new Promise((done) => setTimeout(done, 80)); await route.fulfill({ json: list }); });
  await page.goto('/gallery');
  const lastId = list.at(-1).id;
  const last = page.locator('#wall li', { hasText: lastId });
  await expect(last).toBeAttached();
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(300); // the browser notes the place a moment later
  await page.reload();
  await expect(last).toBeAttached();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(900);
  // from someone else's piece, back to where it hangs
  await last.getByRole('link').click();
  await expect(id(page)).toHaveText(lastId);
  await id(page).click();
  await expect(last).toBeInViewport();
});

test('a link to what someone pushed opens on it in a browser that has never been here', async ({ page }) => {
  const p = piece(), made = SHAPE.hash(p);
  await page.route('**/api/pieces', (route) => route.fulfill({ json: [{ id: made, p }] }));
  await page.goto('/#' + made);
  await expect(page.locator('#id')).toHaveText(made);
  // it stands: the page builds nothing else
  await page.waitForTimeout(6000);
  await expect(page.locator('#id')).toHaveText(made);
  await id(page).click();
  await expect(page.locator('#wall .now')).toHaveText(made);
});

test('a link to nothing leaves the page as it is, also without a server', async ({ page }) => {
  await still(page);
  await page.goto('/#0123456');
  await expect(id(page)).toHaveText(ID);
  expect(await known(page, await id(page).textContent())).toBe(true);
  await page.route('**/api/pieces', (route) => route.abort());
  await page.goto('/gallery');
  await page.goto('/#0123456');
  await expect(id(page)).toHaveText(ID);
  expect(await known(page, await id(page).textContent())).toBe(true);
});

test('a link that is found late leaves a visitor to what they have begun', async ({ page }) => {
  const p = piece(), made = SHAPE.hash(p);
  let answer;
  const asked = new Promise((resolve) => { answer = resolve; });
  await page.route('**/api/pieces', async (route) => { await asked; await route.fulfill({ json: [{ id: made, p }] }); });
  await still(page);
  await page.goto('/#' + made);
  await expect(id(page)).toHaveText(ID);
  const before = await id(page).textContent();
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(id(page)).not.toHaveText(before);
  const theirs = await id(page).textContent();
  expect(theirs).not.toBe(made);
  const heard = page.waitForResponse('**/api/pieces');
  answer();
  await heard;
  await page.waitForTimeout(300);
  await expect(id(page)).toHaveText(theirs);
});

test('what others pushed can be opened when nothing can be stored', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  });
  const p = piece(), made = SHAPE.hash(p);
  await page.route('**/api/pieces', (route) => route.fulfill({ json: [{ id: made, p }] }));
  await still(page);
  await page.goto('/gallery');
  await page.locator('#wall li', { hasText: made }).getByRole('link').click();
  await expect(page.locator('#id')).toHaveText(made);
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('the page still says who and where, and shows the parts', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(3);
    await expect(page.locator('svg.still')).toBeVisible();
    await expect(page.locator('#line')).toBeVisible();
  });

  test('the gallery says what it needs', async ({ page }) => {
    await page.goto('/gallery');
    await expect(page.locator('noscript p')).toBeVisible();
    await expect(page.getByRole('link').first()).toHaveAttribute('href', './');
  });
});

test('an address that leads nowhere gets the 404 page, in the same dress', async ({ page }) => {
  const answer = await page.goto('/no/such/page');
  expect(answer.status()).toBe(404);
  await expect(page.getByRole('link')).toHaveAttribute('href', '/');
  await expect(page.locator('main p')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('500 15px "Instrument Sans"'))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
});

test('the preview server outlives an address it cannot read', async ({ request }) => {
  test.skip(Boolean(process.env.BASE_URL), 'only the preview server');
  expect((await request.get('/%')).status()).toBe(400);
  expect((await request.get('/%E6%97%A5.html', { maxRedirects: 0 })).headers().location).toBe('/%E6%97%A5');
  expect((await request.get('/')).status()).toBe(200);
});

test('search engines may show the pages, and not the 404 page or the review', async ({ request }) => {
  for (const [address, kept] of [['/', false], ['/gallery', false], ['/review', true], ['/no/such/page', true]]) {
    const answer = await request.get(address);
    expect(answer.headers()['x-robots-tag'], address).toBeUndefined();
    expect((await answer.text()).includes('noindex'), address).toBe(kept);
  }
});

test('answers with the headers the site relies on', async ({ request }) => {
  const home = await request.get('/');
  const html = await home.text();
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['x-frame-options']).toBe('DENY');
  expect(home.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(home.headers()['cache-control']).toContain('must-revalidate');
  expect(html).toContain('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-');

  // a font never changes under its name, so it is kept for good
  const font = /<link rel="preload" href="(\/fonts\/[^"]+\.woff2)"/.exec(html)[1];
  expect((await request.get(font)).headers()['cache-control']).toBe('public, max-age=31536000, immutable');

  for (const file of ['/favicon.ico', '/apple-touch-icon.png', '/og.png']) expect((await request.get(file)).status()).toBe(200);
});
