/* The eight parts, what they can be, and what a visitor made of them.
   Both pages load this first. An arrangement is eight places [x, y, turn] in units, y growing downward:
   the six bars, the ring, the accent. In the solid version it also has an order, lowest part first. */
const GEO = (() => {
  'use strict';

  const solid = new URLSearchParams(location.search).has('solid');
  const RAD = Math.PI / 180;
  const BARS = 6;
  const KINDS = [...Array(BARS).fill('bar'), 'ring', 'accent'];
  const N = KINDS.length;
  const SIZE = { bar: [4, 1], ring: [5, 5], accent: [2.1, 0.8] };

  /* ---------- the things ---------- */

  const rows = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
  // four bars as a square frame, the same size as the ring
  const frame = (x, y) => [[x - 0.5, y - 2, 0], [x + 2, y - 0.5, 90], [x + 0.5, y + 2, 0], [x - 2, y + 0.5, 90]];
  // bars standing out from a point like spokes, r units away
  const spokes = (turns, x, y, r) => turns.map((g) => [x + Math.cos(g * RAD) * r, y + Math.sin(g * RAD) * r]);

  // Where two black parts overlap they cancel out.
  const CUT = {
    eclipse: { bars: rows.map((y) => [0, y, 0]), o: [0, 0], acc: [0, -3.9, 0] },
    nut: { bars: spokes([90, 150, 210, 270, 330, 30], 0, 0, 3.964).map((c, i) => [...c, i * 60]), o: [0, 0], acc: [4.6, -3.7, -33] },
    colonnade: { bars: [-6, -4, -2, 0, 2, 4].map((x) => [x, 0, 90]), o: [0, 0], acc: [0, -3, 0] },
    fan: { bars: spokes(rows.map((i) => i * 15), -3.5, 0, 5).map((c, i) => [...c, rows[i] * 15]), o: [-3.5, 0], acc: [4.4, 0, 90] },
    link: { bars: [...frame(-2, -1.5), [4, 1.5, 90], [1.5, 4, 0]], o: [1.5, 1.5], acc: [4, -1.8, 90] },
    lean: { bars: rows.map((i) => [i * 1.5 + 0.25, 0, 75]), o: [-2, 0], acc: [5.3, -2.4, -15] },
    half: { bars: [...[-2, -1, 0, 1, 2].map((y) => [-2, y, 0]), [3, 0, 90]], o: [0, 0], acc: [4.4, 0, 90] },
    plinth: { bars: [2.5, 3.5, 4.5].flatMap((y) => [[-1, y, 0], [3, y, 0]]), o: [1, 0], acc: [6.3, 4.5, 0] },
    legs: { bars: rows.map((i) => [i * 1.5, 2.5, 90 - i * 7.5]), o: [0, -1], acc: [0, -4.4, 0] },
    bug: { bars: [[-2.5, -2, 30], [2.5, -2, -30], [-2.5, 2, -30], [2.5, 2, 30], [-3.5, 0, 0], [3.5, 0, 0]], o: [0, 0], acc: [0, -3.2, 0] },
    weave: { bars: [[0, -1.5, 0], [0, 0, 0], [0, 1.5, 0], [-1.5, 0, 90], [0, 0, 90], [1.5, 0, 90]], o: [1.5, 0], acc: [-3, -2.5, -33] },
    braid: { bars: rows.map((i, k) => [0, i * 1.5, k % 2 ? -45 : 45]), o: [0, 0], acc: [2.6, -4.2, -33] },
    steps: { bars: rows.map((i) => [i * 1.3, -i, 0]), o: [3, 1], acc: [-4.2, 3.1, 0] },
    star: { bars: [0, 30, 60, 90, 120, 150].map((g) => [0, 0, g]), o: [0, 0], acc: [3.4, -2.6, -33] },
    bricks: { bars: [[-2.25, -1.5, 0], [2.25, -1.5, 0], [0, 0, 0], [4.5, 0, 0], [-2.25, 1.5, 0], [2.25, 1.5, 0]], o: [0, -4.5], acc: [5.7, -1.5, 0] },
  };

  // Every part is opaque and lies on the ones before it. The order runs from the lowest: a bar by its number, o the ring, a the accent.
  const SOLID = {
    peek: { bars: rows.map((y) => [0, y + 1.5, 0]), o: [0, -1.5], acc: [2.6, -3.9, -33], order: 'oa123456' },
    deck: { bars: rows.map(() => [0, 3, 0]), o: [0, 0], acc: [0, 3, 0], order: 'a123456o' },
    fence: { bars: rows.map((i) => [i * 1.5, 0, 90]), o: [0, -0.5], acc: [0, 2.9, 0], order: 'ao123456' },
    hand: { bars: [...spokes([-140, -115, -90, -65, -40], 0, 1.5, 2.6).map((c, i) => [...c, i * 25 + 40]), [0, 4.6, 90]], o: [0, 1.5], acc: [-3.2, -1.6, 50], order: 'a6o12345' },
    slats: { bars: rows.map((i) => [i, i * 0.5, 0]), o: [0, 0], acc: [-2.4, 2.4, -33], order: 'ao123456' },
    shelf: { bars: [-3.5, -2.5, -1.5, 1.5, 2.5, 3.5].map((y) => [0, y, 0]), o: [0, 0], acc: [3.3, 0.5, 90], order: 'ao123456' },
    tongue: { bars: [2.5, 2, 1.5, 1, 0.5, 0].map((y) => [0, y, 0]), o: [0, -1], acc: [1, 3.5, 90], order: 'ao123456' },
    iris: { bars: spokes([0, 60, 120, 180, 240, 300], 0, 0, 1.3).map((c, i) => [...c, i * 60 + 90]), o: [0, 0], acc: [3.2, -3, -33], order: 'ao123456' },
    heap: { bars: [[-1, 2, 0], [1, 1.5, 15], [-0.5, 0.5, -30], [1, 0, 60], [-1, -1, -60], [0.5, -2, 15]], o: [1, -0.5], acc: [-2.8, 0.4, 75], order: '1a2o3456' },
  };

  const MARKS = '123456oa';
  const thing = ({ bars, o, acc, order = MARKS }) => ({ p: [...bars, [...o, 0], acc], order: [...order].map((c) => MARKS.indexOf(c)) });
  const THINGS = Object.values(solid ? SOLID : CUT).map(thing);

  // The name has its own places on the page, and others on a tall screen. The E is built the way the L is:
  // a stem standing on its lowest bar, with two more bars beside it.
  const NAME = thing({ bars: [[-8, 0.5, 90], [-6.5, 3, 0], [-2.5, 0.5, 90], [0, -1, 0], [0, 1, 0], [-1, 3, 0]], o: [6, 1], acc: [0.4, -2.98, -33] });
  NAME.tall = thing({ bars: [[-4.5, -3.5, 90], [-3, -1, 0], [0.5, -3.5, 90], [3, -5, 0], [3, -3, 0], [2, -1, 0]], o: [-2.5, 3], acc: [3.4, -6.98, -33] }).p;

  function bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    p.forEach(([x, y, r], i) => {
      const [w, h] = SIZE[KINDS[i]], c = Math.abs(Math.cos(r * RAD)), s = Math.abs(Math.sin(r * RAD));
      const hw = KINDS[i] === 'ring' ? w / 2 : (c * w + s * h) / 2, hh = KINDS[i] === 'ring' ? h / 2 : (s * w + c * h) / 2;
      x0 = Math.min(x0, x - hw); x1 = Math.max(x1, x + hw);
      y0 = Math.min(y0, y - hh); y1 = Math.max(y1, y + hh);
    });
    return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 };
  }

  /* ---------- the id ---------- */

  // SHA-1 of a plain ASCII string. The browser's own is missing on pages served over http.
  function sha1(s) {
    const n = s.length, size = ((n + 8) >> 6) * 16 + 16;
    const w = new Array(size).fill(0), x = [];
    for (let i = 0; i < n; i++) w[i >> 2] |= s.charCodeAt(i) << (24 - (i % 4) * 8);
    w[n >> 2] |= 0x80 << (24 - (n % 4) * 8);
    w[size - 1] = n * 8;
    const rol = (v, b) => (v << b) | (v >>> (32 - b));
    const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    for (let i = 0; i < size; i += 16) {
      let [a, b, c, d, e] = h;
      for (let j = 0; j < 80; j++) {
        x[j] = j < 16 ? w[i + j] : rol(x[j - 3] ^ x[j - 8] ^ x[j - 14] ^ x[j - 16], 1);
        const f = j < 20 ? ((b & c) | (~b & d)) + 0x5a827999
          : j < 40 ? (b ^ c ^ d) + 0x6ed9eba1
          : j < 60 ? ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc
          : (b ^ c ^ d) + 0xca62c1d6;
        const t = (rol(a, 5) + f + e + x[j]) | 0;
        e = d; d = c; c = rol(b, 30); b = a; a = t;
      }
      [a, b, c, d, e].forEach((v, k) => { h[k] = (h[k] + v) | 0; });
    }
    return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  // The same picture has the same id wherever it stands, so places count from the corner of the whole.
  function hash(p, order) {
    const b = bounds(p);
    const place = (v) => (Math.round(v * 100 + 1e-4) / 100).toFixed(2); // the nudge keeps halves from falling either way
    const lines = p.map(([x, y, r], i) => {
      const turn = KINDS[i] === 'ring' ? '' : ' ' + (Math.round(((r % 180) + 180) % 180) % 180);
      return `${KINDS[i]} ${place(x - b.x0)} ${place(y - b.y0)}${turn}`;
    });
    return sha1(solid ? 'solid\n' + order.map((i) => lines[i]).join('\n') : lines.sort().join('\n')).slice(0, 7);
  }
  for (const f of [...THINGS, NAME]) f.id = hash(f.p, f.order);
  // The name on two lines is still the name.
  const tallName = hash(NAME.tall, NAME.order);
  function idOf(p, order) {
    const id = hash(p, order);
    return id === tallName ? NAME.id : id;
  }

  /* ---------- what stays between visits ---------- */

  const KEY = solid ? 'geo-solid:' : 'geo:';
  const get = (k) => { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  const valid = (k) => k && /^[0-9a-f]{7}$/.test(k.id)
    && Array.isArray(k.p) && k.p.length === N && k.p.every((c) => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite))
    && (!solid || (Array.isArray(k.order) && k.order.length === N && KINDS.every((_, i) => k.order.includes(i))));
  // newest first
  function kept() {
    const list = get('kept');
    return Array.isArray(list) ? list.filter(valid).map((k) => ({ order: NAME.order, ...k })) : [];
  }
  const write = (list) => set('kept', list.slice(0, 24).map(({ id, t, p, order }) => (solid ? { id, t, p, order } : { id, t, p })));
  const keep = (made) => write([made, ...kept()]);
  const drop = (ids) => write(kept().filter((k) => !ids.has(k.id)));
  const find = (id) => [...THINGS, NAME, ...kept()].find((f) => f.id === id);

  /* ---------- light and dark ---------- */

  // The page follows the visitor's own setting until they choose otherwise. The choice is kept for both versions.
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  let chosen = null; // the choice, in a browser that keeps nothing: it lasts until the page is left
  const stored = () => { if (chosen) return chosen; try { return localStorage.getItem('geo:theme'); } catch (e) { return null; } };
  const dark = () => { const t = stored(); return t === 'dark' || (t !== 'light' && scheme.matches); };
  function dress() {
    const el = document.documentElement, t = stored();
    el.classList.toggle('dark', t === 'dark');
    el.classList.toggle('light', t === 'light');
    const ground = getComputedStyle(el).getPropertyValue('--ground').trim();
    for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = ground;
    for (const b of document.querySelectorAll('.theme')) b.setAttribute('aria-pressed', dark());
  }
  function flip() {
    const want = dark() ? 'light' : 'dark';
    // choosing what the device says anyway means following it again
    const own = (want === 'dark') === scheme.matches ? null : want;
    chosen = null;
    try {
      if (own) localStorage.setItem('geo:theme', own); else localStorage.removeItem('geo:theme');
    } catch (e) { chosen = own; }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !still) document.startViewTransition(dress); else dress();
  }
  scheme.addEventListener('change', dress);
  window.addEventListener('storage', (e) => { if (e.key === 'geo:theme') dress(); });
  for (const b of document.querySelectorAll('.theme')) { b.hidden = false; b.addEventListener('click', flip); }
  dress();

  /* ---------- drawing ---------- */

  // Whole, even numbers of pixels keep the edges sharp.
  const even = (v) => 2 * Math.round(v / 2);
  function scale(el, u) {
    el.style.setProperty('--u', u + 'px');
    el.style.setProperty('--aw', even(SIZE.accent[0] * u) + 'px');
    el.style.setProperty('--ah', even(SIZE.accent[1] * u) + 'px');
    el.style.setProperty('--edge', Math.max(1, Math.round(0.07 * u)) + 'px');
  }
  function pose(x, y, r) {
    if (r % 90 === 0) { x = Math.round(x); y = Math.round(y); }
    return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) translate(-50%, -50%) rotate(${r.toFixed(2)}deg)`;
  }

  return { dark, flip, solid, RAD, BARS, KINDS, SIZE, THINGS, NAME, bounds, idOf, get, set, valid, kept, keep, drop, find, scale, pose };
})();
