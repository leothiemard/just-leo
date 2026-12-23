// What the site has to keep doing, in a desktop Chromium and a phone-sized WebKit.
// Every test also fails on an error in the console, on a file that does not load,
// and on any request that leaves the site.

import { test as base, expect } from '@playwright/test';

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

test('left alone the page goes on building, and on a first visit the name comes second', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  const name = await page.evaluate(() => GEO.NAME.id);
  expect(await id(page).textContent()).not.toBe(name);
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  await expect(id(page)).toHaveText(name, { timeout: 15_000 });
});

test('a press on the page stops the building, and the word that builds hands the page back', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  const standing = await id(page).textContent();
  await page.mouse.click(4, 300);
  await expect(page.locator('html')).toHaveClass(/mine/);
  // longer than the page waits before it builds the next thing
  await page.waitForTimeout(5500);
  await expect(id(page)).toHaveText(standing);
  await page.getByRole('button', { name: 'build', exact: true }).click();
  await expect(page.locator('html')).not.toHaveClass(/mine/);
  await expect(page.locator('#say')).toHaveText(ID, { timeout: 15_000 });
});

test('a page a visitor has changed is still theirs after a reload', async ({ page }) => {
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  await page.getByRole('button', { name: 'Bar 1' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveClass(/mine/);
  // the id is written a moment after a move
  await page.waitForTimeout(300);
  const made = await id(page).textContent();
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/mine/);
  await expect(id(page)).toHaveText(made);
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
  await page.waitForTimeout(5500);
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
  await page.goto('/');
  await expect(id(page)).toHaveText(made);
  await expect(page.locator('html')).toHaveClass(/mine/);
  await page.goto('/gallery');
  await expect(page.getByRole('button', { name: 'Remove ' + made })).toBeVisible();
});

test('a mouse lying where a part used to be does not stop the building', async ({ page }) => {
  // always the first thing, a square of bars, and then the name, which leaves the middle of the page free
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('/');
  await expect(id(page)).toHaveText(ID);
  const middle = await page.evaluate(() => ['--cx', '--cy'].map((name) => parseFloat(document.documentElement.style.getPropertyValue(name))));
  await page.mouse.move(...middle);
  await expect(page.locator('#bench')).toHaveClass(/near/);
  const build = page.getByRole('button', { name: 'build', exact: true });
  await build.focus();
  await page.keyboard.press('Enter');
  const name = await page.evaluate(() => GEO.NAME.id);
  await expect(page.locator('#say')).toHaveText(name, { timeout: 15_000 });
  await expect(page.locator('#bench')).not.toHaveClass(/near/);
  await expect(id(page)).not.toHaveText(name, { timeout: 15_000 });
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

test('the line about the keys never runs into the sentence', async ({ page }) => {
  await still(page);
  for (const width of [721, 760, 781, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Bar 1' }).focus();
    await page.keyboard.press('ArrowRight');
    const room = await page.evaluate(() => {
      const [line, keys] = ['line', 'keys'].map((name) => document.getElementById(name).getBoundingClientRect());
      return keys.width ? keys.left - line.right : null;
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
