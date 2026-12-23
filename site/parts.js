/* The eight parts, what they can be, and what a visitor made of them.
   Every page with parts loads this after shape.js. An arrangement is eight places [x, y, turn] in units, y growing downward:
   the six bars, the ring, the accent. In the solid version it also has an order, lowest part first. */
const GEO = (() => {
  'use strict';

  const solid = new URLSearchParams(location.search).has('solid');
  const { RAD, BARS, KINDS, N, SIZE, places, bounds } = SHAPE;

  /* ---------- the things ---------- */

  const rows = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
  // four bars as a square frame, the same size as the ring
  const frame = (x, y) => [[x - 0.5, y - 2, 0], [x + 2, y - 0.5, 90], [x + 0.5, y + 2, 0], [x - 2, y + 0.5, 90]];
  // bars standing out from a point like spokes, r units away
  const spokes = (turns, x, y, r) => turns.map((g) => [x + Math.cos(g * RAD) * r, y + Math.sin(g * RAD) * r]);

  // a bar by one of its ends, and the way it goes from there
  const from = (x, y, g) => [x + Math.cos(g * RAD) * 2, y + Math.sin(g * RAD) * 2, g];

  // Where two black parts overlap they cancel out. A third of these are only shapes; the others look like something.
  // None is much more than eleven units wide or high, so that all of them fit a phone and a low window.
  // A visit opens on the first.
  const CUT = {
    cap: { bars: [[-1, -4, 0], [-1, -3, 0], [-1, -2, 0], from(1.13, -2.68, 15), from(-0.9, 3.1, 155), from(-0.1, 3.1, 25)], o: [-0.5, 0], acc: [-1, -4.9, 0] },
    eclipse: { bars: rows.map((y) => [0, y, 0]), o: [0, 0], acc: [0, -3.9, 0] },
    person: { bars: [[0, 0.5, 0], [0, 1.5, 0], [-1.5, 4, 90], [1.5, 4, 90], from(-2.3, 0.75, -120), from(2.45, 0.3, 75)], o: [0, -2.5], acc: [3.9, 4.9, 0] },
    nut: { bars: spokes([90, 150, 210, 270, 330, 30], 0, 0, 3.964).map((c, i) => [...c, i * 60]), o: [0, 0], acc: [4.6, -3.7, -33] },
    snail: { bars: [[-2, 3, 0], [2, 3, 0], [3.5, 0.5, 90], from(3.2, -1.7, -110), from(3.9, -1.7, -66), [0.5, 0, 0]], o: [-1.5, 0], acc: [-4.15, 2.1, -20] },
    camera: { bars: [[-2, -2.5, 0], [2, -2.5, 0], [-2, 2.5, 0], [2, 2.5, 0], [-3.5, 0, 90], [3.5, 0, 90]], o: [0, 0], acc: [-2.4, -3.4, 0] },
    fan: { bars: spokes(rows.map((i) => i * 15), -3.5, 0, 5).map((c, i) => [...c, rows[i] * 15]), o: [-3.5, 0], acc: [4.4, 0, 90] },
    bird: { bars: [from(-2.3, -0.7, 200), from(-2.4, 0.4, 180), from(-0.8, 2.5, 95), from(0.9, 2.5, 85), [-2, 7, 0], [2, 7, 0]], o: [0, 0], acc: [3.4, -0.8, 15] },
    ufo: { bars: [[-2, 0, 0], [2, 0, 0], [-2, 1, 0], [2, 1, 0], from(-3, 2, 105), from(3, 2, 75)], o: [0, -1.5], acc: [0, 4.2, -20] },
    link: { bars: [...frame(-2, -1.5), [4, 1.5, 90], [1.5, 4, 0]], o: [1.5, 1.5], acc: [4, -1.8, 90] },
    elephant: { bars: [[-1.5, -1, 0], [-1.5, 0, 0], [-1.5, 1, 0], [-3, 3.5, 90], [0, 3.5, 90], [5.2, 2, 90]], o: [2.5, -0.5], acc: [6.5, 2.2, -30] },
    footballer: { bars: [[0, -1.5, 90], from(-0.45, 1, 115), from(0.5, 1, 30), from(-0.95, -2.8, 125), from(0.95, -2.8, -35), [-1.5, 5.3, 0]], o: [5.1, 0], acc: [0, -4.3, 0] },
    steps: { bars: rows.map((i) => [i * 1.3, -i, 0]), o: [3, 1], acc: [-4.2, 3.1, 0] },
    satellite: { bars: [-3.2, 3.2].flatMap((d) => [-0.8, 0, 0.8].map((k) => [d + k, k - d, -45])), o: [0, 0], acc: [-2.55, -2.55, 45] },
    rabbit: { bars: [from(-1, -1.7, -100), from(1.3, -1.6, -65), [0, 3, 0], [0, 4, 0], [-2, 5, 0], [2, 5, 0]], o: [0, 0], acc: [3.6, 3, -60] },
    colonnade: { bars: [-6, -4, -2, 0, 2, 4].map((x) => [x, 0, 90]), o: [0, 0], acc: [0, -3, 0] },
    fishbone: { bars: [[0.1, -0.1, -45], from(1.6, -2.1, -90), from(2.1, -1.6, 0), [-0.55, 0.55, 45], [0.3, -0.3, 45], [1.15, -1.15, 45]], o: [-2.83, 2.83], acc: [-3.6, -1.2, -45] },
    house: { bars: [from(0.29, -3.6, 35), from(-0.29, -3.6, 145), [-2.5, 1, 90], [2.5, 1, 90], [-2, 3.5, 0], [2, 3.5, 0]], o: [0, 0.8], acc: [2.4, -4, 90] },
    half: { bars: [...[-2, -1, 0, 1, 2].map((y) => [-2, y, 0]), [3, 0, 90]], o: [0, 0], acc: [4.4, 0, 90] },
    dog: { bars: [[0, 0, 0], [0, 1, 0], [-1.5, 3.5, 90], [1.5, 3.5, 90], from(-2.1, -0.3, -105), [1.9, -1.7, 75]], o: [3, -2.7], acc: [6.4, -2, 0] },
    runner: { bars: [from(1.1, -0.9, 120), from(-1.2, 2.9, 150), from(-0.6, 2.9, 40), from(1.8, -0.3, 25), from(0.2, -0.6, 195), from(-4.1, 4.3, -95)], o: [2.4, -3.2], acc: [-1.4, -3.3, 10] },
    star: { bars: [0, 30, 60, 90, 120, 150].map((g) => [0, 0, g]), o: [0, 0], acc: [3.4, -2.6, -33] },
    plant: { bars: [[0, 6, 0], [0, 7, 0], [0, 3.5, 90], from(0.8, 4.8, -35), from(-0.8, 4.8, -145), [0, 5, 0]], o: [0, -1], acc: [-3.4, -2.6, -45] },
    stag: { bars: [from(-1.1, -2.1, -105), from(1.1, -2.1, -75), from(-2, -3.1, -145), from(2, -3.1, -35), from(-2.1, -5, -130), from(2.1, -5, -50)], o: [0, 0], acc: [0, 3.1, 0] },
  };

  // Every part is opaque and lies on the ones before it. The order runs from the lowest: a bar by its number, o the ring, a the accent.
  const SOLID = {
    cap: { ...CUT.cap, order: 'o564123a' },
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

  // The name has its own places on the page, and others on a tall screen. L and E are as high as a bar is long, so
  // that the three arms of the E stand beside its stem and are all the same; the ring goes half a unit past them.
  const NAME = thing({ bars: [[-8, 1, 90], [-5.5, 2.5, 0], [-2, 1, 90], [0.5, -0.5, 0], [0.5, 1, 0], [0.5, 2.5, 0]], o: [6, 1], acc: [0.4, -2.48, -33] });
  NAME.tall = thing({ bars: [[-5, -2.5, 90], [-2.5, -1, 0], [1, -2.5, 90], [3.5, -4, 0], [3.5, -2.5, 0], [3.5, -1, 0]], o: [-3, 3], acc: [3.4, -5.98, -33] }).p;

  /* ---------- the id ---------- */

  const hash = (p, order) => SHAPE.hash(p, solid ? order : null);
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
    && places(k.p)
    && (!solid || (Array.isArray(k.order) && k.order.length === N && KINDS.every((_, i) => k.order.includes(i))));
  const clean = (all) => (Array.isArray(all) ? all.filter(valid).map((f) => ({ order: NAME.order, ...f })) : []);
  const list = (k) => clean(get(k));
  // newest first
  const kept = () => list('kept');
  const write = (list) => set('kept', list.slice(0, 24).map(({ id, t, p, order, sent }) => ({ id, t, p, order: solid ? order : undefined, sent })));
  const keep = (made) => write([made, ...kept()]);
  const drop = (id) => write(kept().filter((k) => k.id !== id));
  // back to where it was among the others
  const restore = (made) => write([made, ...kept().filter((k) => k.id !== made.id)].sort((a, b) => (b.t || 0) - (a.t || 0)));
  // pushed: a copy of it has left this browser
  const send = (id) => write(kept().map((k) => (k.id === id ? { ...k, sent: true } : k)));
  // What other visitors pushed and was merged: as this browser last heard it, and as the server has it now.
  const others = () => list('others');
  const hear = () => fetch('/api/pieces', { signal: AbortSignal.timeout(10_000) })
    .then((answer) => (answer.ok ? answer.json() : Promise.reject(answer.status)))
    .then((all) => { set('others', all); return clean(all); });
  const find = (id) => [...THINGS, NAME, ...kept(), ...others()].find((f) => f.id === id);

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

  return { dark, flip, solid, RAD, BARS, KINDS, SIZE, THINGS, NAME, bounds, idOf, get, set, valid, kept, keep, drop, restore, send, others, hear, find, scale, pose };
})();
