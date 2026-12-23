/* The page.
   The name is made of eight loose parts: six bars, a ring and an accent.
   The page keeps building things out of them, until a visitor takes one. */
(() => {
  'use strict';

  const { solid, RAD, BARS, KINDS, SIZE, THINGS, NAME, bounds, idOf } = GEO;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const bench = $('bench'), inkEl = $('ink'), overEl = $('over');
  const idEl = $('id'), sayEl = $('say');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => still.matches;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const cap = (v, m) => clamp(v, -m, m);
  const soft = (v, m) => m * Math.tanh(v / m); // never quite gets to m
  const lerp = (a, b, t) => a + (b - a) * t;
  const half = (v) => Math.round(v * 2) / 2;
  const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const out = (t) => 1 - Math.pow(1 - t, 3);
  const late = (t) => t * t * (2.2 - 1.2 * t); // arrives still moving
  // a bar looks the same after half a turn
  const upright = (r) => { r = ((r % 180) + 180) % 180; return r > 90 ? r - 180 : r; };
  const near = (r, from) => r + Math.round((from - r) / 180) * 180;

  /* ---------- the parts ---------- */

  bench.classList.add(solid ? 'solid' : 'cut');

  const LABELS = KINDS.map((kind, i) => (kind === 'bar' ? 'Bar ' + (i + 1) : kind === 'ring' ? 'Ring' : 'Accent'));
  const parts = KINDS.map((kind, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'part ' + kind;
    el.setAttribute('aria-label', LABELS[i]);
    el.setAttribute('aria-describedby', kind === 'ring' ? 'moves' : 'moves turns');
    (kind === 'accent' && !solid ? overEl : inkEl).appendChild(el);
    const p = {
      kind, el, w: SIZE[kind][0], h: SIZE[kind][1],
      x: 0, y: 0, r: 0, anim: null,                   // where it is, and where it is going
      ox: 0, oy: 0, or: 0, vx: 0, vy: 0, vr: 0,       // how far it has been knocked off that place, only for show
    };
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) mark(focused, p); });
    el.addEventListener('blur', () => mark(focused, null));
    el.addEventListener('keydown', (e) => key(p, e));
    el.addEventListener('click', () => { lift(p); tap(p, rest(p)); report(p); });
    return p;
  });
  const ring = parts[BARS], accent = parts[BARS + 1];
  if (!solid) {
    for (const c of ['a', 'b']) {
      const t = document.createElement('div');
      t.className = 'tint ' + c;
      inkEl.appendChild(t);
    }
  }

  // The outline around a part: one for the keyboard, one for the mouse when nothing may move by itself.
  const outline = () => {
    const el = document.createElement('div');
    el.className = 'mark';
    el.hidden = true;
    overEl.appendChild(el);
    return { el, p: null };
  };
  const focused = outline(), hovered = outline();
  function mark(m, p) {
    m.p = p;
    m.el.hidden = !p;
    if (m === focused) $('keys').hidden = !p;
    if (!p) return;
    m.el.style.width = p.w * u + 10 + 'px';
    m.el.style.height = p.h * u + 10 + 'px';
    m.el.style.borderRadius = p.kind === 'ring' ? '50%' : '0';
    m.el.style.transform = p.el.style.transform;
  }

  /* ---------- who lies on top of whom ---------- */

  let stack = parts.slice(); // lowest first
  let plan = null;           // the order a build is on its way to

  function restack(order) {
    stack = order;
    if (solid) stack.forEach((p, i) => { p.el.style.zIndex = i + 1; });
  }
  // Where parts cancel out the order cannot be seen, except that the accent is on top.
  function lift(p) {
    const up = (list) => {
      list = [...list.filter((q) => q !== p), p];
      return solid ? list : [...list.filter((q) => q !== accent), accent];
    };
    restack(up(stack));
    if (plan) plan = up(plan);
  }

  // Can a line be drawn between the two? The ring counts as a disc.
  function apart(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const sides = (p) => { const c = Math.cos(p.r * RAD), s = Math.sin(p.r * RAD); return [[c, s], [-s, c]]; };
    const reach = (p, [ax, ay]) => {
      if (p.kind === 'ring') return p.w / 2;
      const [l, t] = sides(p);
      return Math.abs(ax * l[0] + ay * l[1]) * p.w / 2 + Math.abs(ax * t[0] + ay * t[1]) * p.h / 2;
    };
    return [...sides(a), ...sides(b), [dx / d, dy / d]].some((n) => Math.abs(dx * n[0] + dy * n[1]) > reach(a, n) + reach(b, n) + 0.15);
  }
  // During a build two parts trade places in the stack while they do not touch, or else in full flight.
  function sortStack(now) {
    const list = stack.slice();
    const far = (p) => !p.anim || p.anim.glide || p.anim.home || (now - p.anim.t0) / p.anim.ms > 0.5;
    let sorted = false, changed = false;
    while (!sorted) {
      sorted = true;
      for (let i = 0; i < list.length - 1; i++) {
        const a = list[i], b = list[i + 1];
        if (plan.indexOf(a) < plan.indexOf(b) || !(apart(a, b) || (far(a) && far(b)))) continue;
        list[i] = b; list[i + 1] = a;
        sorted = false; changed = true;
      }
    }
    if (changed) restack(list);
    if (list.every((p, i) => p === plan[i])) plan = null;
  }

  /* ---------- the bench ---------- */

  let u = 56, cx = 0, cy = 0, W = 0, H = 0, tall = false;

  const even = (v) => Math.max(8, 2 * Math.floor(v / 2));
  // Sets the unit and the middle. An arrangement that would stick out is moved, and if need be drawn smaller.
  function measure(p) {
    W = window.innerWidth;
    H = window.innerHeight;
    tall = W / H < 0.8;
    // on a tall screen the widest thing, eleven units and a bit, still has a margin
    u = tall ? even(Math.min((W - 28) / 11.1, (H - 230) * 0.94 / 13.6)) : even(Math.min(W * 0.84 / 15, H * 0.52 / 7.5));
    const middle = () => {
      cx = Math.round(W / 2);
      cy = Math.round(tall ? H / 2 + 1.3 * u : H / 2 - 0.2 * u);
    };
    middle();
    if (p && p.some(([x, y]) => !inside(x, y))) {
      const b = bounds(p), pad = 8;
      u = Math.min(u, even(Math.min((W - 2 * pad) / b.w, (H - 2 * pad) / b.h)));
      middle();
      cx = Math.round(clamp(cx, pad - b.x0 * u, W - pad - b.x1 * u));
      cy = Math.round(clamp(cy, pad - b.y0 * u, H - pad - b.y1 * u));
    }
    GEO.scale(root, u);
    root.style.setProperty('--cx', cx + 'px');
    root.style.setProperty('--cy', cy + 'px');
    readWords();
  }
  // how far the middle of a part may go: half a unit from the edge of the page
  const limits = () => [0.5 - cx / u, (W - cx) / u - 0.5, 0.5 - cy / u, (H - cy) / u - 0.5];
  function inside(x, y) {
    const [x0, x1, y0, y1] = limits(), e = 0.01;
    return x > x0 - e && x < x1 + e && y > y0 - e && y < y1 + e;
  }

  function draw(p) {
    p.el.style.transform = GEO.pose(cx + (p.x + soft(p.ox, 0.6)) * u, cy + (p.y + soft(p.oy, 0.6)) * u, p.r + soft(p.or, 14));
    for (const m of [focused, hovered]) if (m.p === p) m.el.style.transform = p.el.style.transform;
    showId();
  }

  /* ---------- places ---------- */

  // The words have to stay readable. A black part laid on them only turns them over, but the accent hides them,
  // and so does every part of the solid kind: those do not come to rest on the words.
  let words = [];
  function readWords() {
    words = [...document.querySelectorAll('.head header, .tools, .links, #line')]
      .map((el) => el.getBoundingClientRect())
      .filter((b) => b.width)
      .map((b) => [(b.left - cx) / u, (b.top - cy) / u, (b.right - cx) / u, (b.bottom - cy) / u]);
  }
  function clear(p, x, y, r) {
    if (!solid && p.kind !== 'accent') return [x, y];
    const c = Math.abs(Math.cos(r * RAD)), s = Math.abs(Math.sin(r * RAD)), gap = 0.2;
    const hw = p.kind === 'ring' ? p.w / 2 : (c * p.w + s * p.h) / 2, hh = p.kind === 'ring' ? p.h / 2 : (s * p.w + c * p.h) / 2;
    const [x0, x1, y0, y1] = limits();
    for (const [l, t, rt, b] of words) {
      if (x + hw <= l - gap || x - hw >= rt + gap || y + hh <= t - gap || y - hh >= b + gap) continue;
      // the shortest way off that stays on the page
      const ways = [[l - gap - hw, y], [rt + gap + hw, y], [x, t - gap - hh], [x, b + gap + hh]]
        .filter(([a, d]) => a >= x0 && a <= x1 && d >= y0 && d <= y1)
        .sort((a, d) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(d[0] - x, d[1] - y));
      if (ways.length) [x, y] = ways[0];
    }
    return [x, y];
  }

  // Bars and the ring land on the lattice. The accent goes wherever it is put.
  function landing(p, x = p.x, y = p.y, r = p.r) {
    const [x0, x1, y0, y1] = limits();
    if (p.kind === 'accent') return [...clear(p, clamp(x, x0, x1), clamp(y, y0, y1), r), r];
    const on = (v, a, b) => clamp(half(v), Math.ceil(a * 2) / 2, Math.floor(b * 2) / 2);
    r = p.kind === 'ring' ? 0 : Math.round(r / 15) * 15;
    [x, y] = clear(p, x, y, r);
    return [on(x, x0, x1), on(y, y0, y1), r];
  }
  // where a part is, or will be once it has stopped
  function rest(p) {
    if (holds(p) || (p.anim && p.anim.glide)) return landing(p);
    return p.anim ? p.anim.to : [p.x, p.y, p.r];
  }

  // Put a thing in the middle of the free part of the bench, whatever its shape.
  function centre(p) {
    const b = bounds(p);
    const dx = half(-(b.x0 + b.x1) / 2), dy = half((tall ? -1.3 : 0.2) - (b.y0 + b.y1) / 2);
    return p.map(([x, y, r]) => [x + dx, y + dy, r]);
  }
  const placed = (f) => (f.tall ? (tall ? f.tall : f.p) : centre(f.p));

  /* ---------- moving the parts ---------- */

  let raf = 0, last = 0;
  const loose = (p) => p.ox || p.oy || p.or || p.vx || p.vy || p.vr;

  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    const dt = clamp((now - last) / 1000, 0, 0.04);
    last = now;
    for (const p of parts) {
      if (!p.anim && !loose(p)) continue;
      if (loose(p)) spring(p, dt);
      if (!p.anim) draw(p); else if (p.anim.glide) glide(p, dt); else if (p.anim.home) homing(p, dt); else travel(p, now);
    }
    if (plan) sortStack(now);
    if (building && !parts.some((p) => p.anim)) landed();
    raf = plan || parts.some((p) => p.anim || loose(p)) ? requestAnimationFrame(tick) : 0;
  }

  function travel(p, now) {
    const a = p.anim, t = clamp((now - a.t0) / a.ms, 0, 1);
    if (t === 1) { arrive(p, a.to, a.then); return; }
    const e = a.ease(t);
    p.x = lerp(a.from[0], a.to[0], e);
    p.y = lerp(a.from[1], a.to[1], e);
    p.r = lerp(a.from[2], a.to[2], e);
    draw(p);
  }
  function arrive(p, to, then) {
    p.anim = null;
    [p.x, p.y] = to;
    p.r = upright(to[2]);
    draw(p);
    if (then) then();
  }
  function send(p, to, ms, wait = 0, ease = inOut, then) {
    if (calm() || !ms) { arrive(p, to, then); return; }
    p.anim = { from: [p.x, p.y, p.r], to, t0: performance.now() + wait, ms, ease, then };
    wake();
  }

  // Let go of at speed, a part slides on, slows down, bounces softly off the edges, and lands.
  function glide(p, dt) {
    const a = p.anim, k = Math.exp(-dt / 0.22), from = [p.x, p.y];
    p.x += a.vx * dt; p.y += a.vy * dt; p.r += a.vr * dt;
    brush(from, [p.x, p.y], 1.1, p);
    a.vx *= k; a.vy *= k; a.vr *= k;
    const [x0, x1, y0, y1] = limits();
    if (p.x < x0 || p.x > x1) { p.x = clamp(p.x, x0, x1); a.vx *= -0.45; }
    if (p.y < y0 || p.y > y1) { p.y = clamp(p.y, y0, y1); a.vy *= -0.45; }
    draw(p);
    // nearly out of speed: from here it is drawn to the place it would have stopped at anyway
    if (Math.hypot(a.vx, a.vy) < 2.4 && Math.abs(a.vr) < 70) settle(p, a.vx, a.vy, a.vr);
  }

  // A part comes to rest on the lattice without a jump: it is pulled there, and keeps the speed it had.
  const STOP = 0.22, PULL = 13;
  function settle(p, vx = 0, vy = 0, vr = 0) {
    const to = landing(p, p.x + vx * STOP, p.y + vy * STOP, p.r + vr * STOP);
    if (calm()) { arrive(p, to); return; }
    p.anim = { home: true, to, vx, vy, vr };
    wake();
  }
  function homing(p, dt) {
    const a = p.anim, h = dt / 3;
    for (let i = 0; i < 3; i++) {
      a.vx += (-PULL * PULL * (p.x - a.to[0]) - 2 * PULL * a.vx) * h; p.x += a.vx * h;
      a.vy += (-PULL * PULL * (p.y - a.to[1]) - 2 * PULL * a.vy) * h; p.y += a.vy * h;
      a.vr += (-PULL * PULL * (p.r - a.to[2]) - 2 * PULL * a.vr) * h; p.r += a.vr * h;
    }
    if (Math.hypot(p.x - a.to[0], p.y - a.to[1]) < 0.004 && Math.abs(p.r - a.to[2]) < 0.2 && Math.hypot(a.vx, a.vy) < 0.06 && Math.abs(a.vr) < 3) { arrive(p, a.to); return; }
    draw(p);
  }

  /* ---------- knocked, and springing back ---------- */

  function spring(p, dt) {
    const h = dt / 4;
    for (let i = 0; i < 4; i++) {
      p.vx += (-110 * p.ox - 15 * p.vx) * h; p.ox += p.vx * h;
      p.vy += (-110 * p.oy - 15 * p.vy) * h; p.oy += p.vy * h;
      p.vr += (-110 * p.or - 15 * p.vr) * h; p.or += p.vr * h;
    }
    if (Math.abs(p.ox) + Math.abs(p.oy) < 0.002 && Math.abs(p.or) < 0.05 && Math.abs(p.vx) + Math.abs(p.vy) < 0.03 && Math.abs(p.vr) < 0.6) {
      p.ox = p.oy = p.or = p.vx = p.vy = p.vr = 0;
    }
  }

  // Something passes from one point to another, in units: the parts it crosses are dragged along a little.
  function brush(from, to, gain = 1, by = null) {
    if (calm()) return;
    const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.25));
    const dx = (to[0] - from[0]) / n, dy = (to[1] - from[1]) / n;
    for (let k = 1; k <= n; k++) {
      const x = from[0] + dx * k, y = from[1] + dy * k;
      let g = 10 * gain;
      for (let i = stack.length - 1; i >= 0; i--) {
        const p = stack[i];
        if (p === by || p.anim || holds(p) || !hit(p, x, y, 0)) continue;
        p.vx = cap(p.vx + dx * g, 14);
        p.vy = cap(p.vy + dy * g, 14);
        if (p !== ring) p.vr = cap(p.vr + ((x - p.x) * dy - (y - p.y) * dx) * g * 12, 420);
        g *= 0.72; // the lower in the stack, the less it is dragged
      }
    }
    if (parts.some(loose)) wake();
  }

  // The accent lands, and everything else jumps away from it.
  function knock() {
    if (calm()) return;
    for (const p of parts) {
      if (p === accent || p.anim || holds(p)) continue;
      const dx = p.x - accent.x, dy = p.y - accent.y, d = Math.hypot(dx, dy);
      const [nx, ny] = d < 0.01 ? [0.6, 0.8] : [dx / d, dy / d];
      const push = Math.min(12, 16 / (0.6 + 0.5 * d));
      p.vx += nx * push;
      p.vy += ny * push;
      if (p !== ring) p.vr += (nx > 0 ? 14 : -14) * push;
    }
    wake();
  }

  /* ---------- whose turn it is ---------- */

  // Left alone, the page goes on building: one thing, a pause, the next. A press on the page, a part taken or a key
  // stops that, and the page stays as it is left. The word that builds hands the page back.
  // A thing stands about as long as it takes to look over the page, and to take a part before it goes.
  const FIRST = 5000, HOLD = 7000;
  let auto = !calm(), autoTimer = 0;
  let awaited = '';  // the id of a thing that was asked for and is being looked up
  let stood = false; // a thing was asked for by its id, and stands until something else is built
  let aim = null;    // the part under the mouse
  let mouseAt = null; // where the mouse is, in pixels
  function turns() {
    root.classList.toggle('mine', !auto);
    if (!auto) clearTimeout(autoTimer);
  }
  function stay() {
    if (!auto) return;
    auto = false;
    turns();
  }
  function took() {
    moved = true;
    own = true;
    awaited = '';
    stay();
  }
  // asked for less motion halfway through a visit, the page stops too
  still.addEventListener('change', () => { if (calm()) stay(); });
  // the wait before the next thing
  function idle(ms) {
    clearTimeout(autoTimer);
    if (auto && !document.hidden) autoTimer = setTimeout(carryOn, ms);
  }
  function carryOn() {
    if (!auto) return;
    // not under a hand, and not while someone is about to take a part
    if (held.size || aim || building || bench.contains(document.activeElement) || parts.some((p) => p.anim)) { idle(900); return; }
    // The word that builds is pressed as the page builds: that is the control for it.
    redraw(build);
    arrange(next(), { then: () => idle(HOLD) });
  }
  document.addEventListener('visibilitychange', () => idle(FIRST));
  window.addEventListener('pageshow', (e) => { if (e.persisted) idle(HOLD); });

  /* ---------- building ---------- */

  let fig = null;      // what was built last
  let moved = false;   // whether someone has moved a part since, and it is not kept yet
  let own = false;     // whether what stands is a visitor's, kept or not
  let building = null; // what to do once the build has landed

  // Which bar goes where: the choice that moves them least.
  function assign(free, slots) {
    let best = null, bestCost = Infinity;
    const used = [], cur = [];
    (function go(i, cost) {
      if (cost >= bestCost) return;
      if (i === free.length) { best = cur.slice(); bestCost = cost; return; }
      slots.forEach((t, s) => {
        if (used[s]) return;
        const b = free[i];
        used[s] = true; cur[i] = s;
        go(i + 1, cost + Math.hypot(b.x - t[0], b.y - t[1]) + Math.abs(near(t[2], b.r) - b.r) / 60);
        used[s] = false;
      });
    })(0, 0);
    return best;
  }

  function arrange(f, { instant = calm(), slow = 1, then = () => {} } = {}) {
    const to = placed(f);
    const was = [u, cx, cy];
    measure(to);
    if (u !== was[0] || cx !== was[1] || cy !== was[2]) {
      for (const p of parts) {
        p.x = (was[1] + p.x * was[0] - cx) / u;
        p.y = (was[2] + p.y * was[0] - cy) / u;
      }
    }

    // who takes which place; a bar in someone's hand gets one that is left over
    const bars = parts.slice(0, BARS), free = bars.filter((b) => !holds(b));
    const map = assign(free, to.slice(0, BARS));
    const takes = [];
    free.forEach((b, i) => { takes[map[i]] = b; });
    for (const b of bars) if (holds(b)) takes[bars.findIndex((_, s) => !takes[s])] = b;
    takes.push(ring, accent);

    fig = f;
    moved = false;
    own = false;
    building = then;
    // the lattice shows while the parts are on their way, as it does under a hand
    bench.classList.toggle('working', !instant);
    if (THINGS.includes(f)) GEO.set('last', f.id);
    plan = f.order.map((i) => takes[i]);
    if (instant || !solid) { restack(plan); plan = null; }

    let end = 0, turn = 0;
    takes.forEach((p, i) => {
      if (holds(p)) return;
      const at = [to[i][0], to[i][1], p === ring ? 0 : near(to[i][2], p.r)];
      if (instant) { send(p, at, 0); return; }
      if (p === accent) {
        // the blue is late, and knocks the others when it gets there
        send(p, at, 420, end + 220, late, knock);
        return;
      }
      const d = Math.hypot(at[0] - p.x, at[1] - p.y) + Math.abs(at[2] - p.r) / 45;
      const wait = turn++ * 110 * slow;
      if (d < 0.01) { p.anim = null; return; }
      const ms = clamp(480 + d * 26, 480, 860) * slow;
      end = Math.max(end, wait + ms);
      send(p, at, ms, wait);
    });
    if (!parts.some((p) => p.anim)) landed();
  }
  function landed() {
    const then = building;
    building = null;
    bench.classList.remove('working');
    // the part under a mouse that lies still may have gone elsewhere
    if (aim && !held.size) hover(under(units(mouseAt), 2));
    note();
    if (then) then();
  }

  // The next thing to build. Every one comes round before any comes twice.
  let bag = null;
  function next() {
    if (!bag || !bag.length) {
      const all = bag ? [...THINGS, NAME] : THINGS.filter((f) => f !== fig);
      for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
      }
      // The page opens on something else. On a new visit the name comes straight after it, and where nothing
      // moves by itself too; on a page loaded again it is the third, fourth or fifth thing.
      if (!bag && fig !== NAME) all.splice(begins || calm() ? 0 : 1 + Math.floor(Math.random() * 3), 0, NAME);
      if (all[0] === fig) all.push(all.shift());
      bag = all;
    }
    return bag.shift();
  }

  /* ---------- the id in the corner, and keeping what was made ---------- */

  const order = () => (plan || stack).map((p) => parts.indexOf(p));
  const finalId = () => idOf(parts.map(rest), order());
  const link = (id) => { idEl.href = `gallery.html${solid ? '?solid' : ''}#${id}`; };

  let idTimer = 0;
  function showId() {
    if (!idTimer) idTimer = setTimeout(writeId, 70);
  }
  function writeId() {
    idTimer = 0;
    if (calm() && held.size) return;
    const id = idOf(parts.map((p) => (p.anim || holds(p) ? landing(p) : [p.x, p.y, p.r])), stack.map((p) => parts.indexOf(p)));
    if (idEl.textContent === id) return;
    idEl.textContent = id;
    idEl.setAttribute('aria-label', id + ', gallery');
    link(id);
  }

  // Only what someone has moved, and only if it is not there already.
  function keep() {
    if (!moved) return false;
    moved = false;
    const id = finalId();
    if (GEO.find(id)) return false;
    const places = parts.map((p) => { const [x, y, r] = rest(p); return [x, y, upright(r)]; });
    return GEO.keep({ id, t: Date.now(), p: places, order: order() });
  }
  // Where the parts are is kept too: loaded again, the page goes on from there.
  function note() {
    GEO.set('at', { id: finalId(), p: parts.map((p) => { const [x, y, r] = rest(p); return [x, y, upright(r)]; }), order: order() });
  }
  // In the same tab a page that was the visitor's stays theirs over a reload.
  const tab = {
    get: () => { try { return sessionStorage.getItem('geo:mine'); } catch (e) { return null; } },
    set: (whose) => { try { sessionStorage.setItem('geo:mine', whose); } catch (e) { /* no storage, no memory */ } },
  };
  const begins = tab.get() === null; // a new visit: nothing was left in this tab
  function save() {
    note();
    tab.set(moved ? 'moved' : own || stood || (!auto && !calm()) ? '1' : '');
  }
  window.addEventListener('pagehide', () => { keep(); save(); });
  // A phone may end a page in the background without telling it. Loaded again, the page knows what was not kept yet.
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  for (const type of ['click', 'auxclick']) idEl.addEventListener(type, () => { link(finalId()); keep(); });
  idEl.addEventListener('animationend', () => idEl.classList.remove('drawn'));

  /* ---------- holding a part ---------- */

  const held = new Map();  // pointer id -> what it holds
  const trail = new Map(); // pointer id -> where it was, in pixels
  function holds(p) {
    for (const h of held.values()) if (h.p === p) return true;
    return false;
  }

  // Is this point, in units, on the part? (slop: a finger is wider than a cursor)
  function hit(p, x, y, slop) {
    const dx = x - p.x, dy = y - p.y;
    if (p.kind === 'ring') {
      const d = Math.hypot(dx, dy);
      return d <= 2.5 + slop && d >= 1.5 - slop;
    }
    const c = Math.cos(p.r * RAD), s = Math.sin(p.r * RAD);
    return Math.abs(dx * c + dy * s) <= p.w / 2 + slop && Math.abs(dy * c - dx * s) <= p.h / 2 + slop;
  }
  function under([x, y], slop) {
    const top = stack.slice().reverse();
    return top.find((p) => hit(p, x, y, 0)) || top.find((p) => hit(p, x, y, slop / u)) || null;
  }
  const units = ([x, y]) => [(x - cx) / u, (y - cy) / u];

  bench.addEventListener('pointerdown', (e) => {
    trail.set(e.pointerId, [e.clientX, e.clientY]);
    if (e.button > 0 || e.ctrlKey) return;
    stay();
    const p = under(units([e.clientX, e.clientY]), e.pointerType === 'mouse' ? 2 : 12);
    if (p && !holds(p)) grab(e, p, [e.clientX, e.clientY]);
  });

  // A part may lie on the words. A press there that moves takes the part; one that does not belongs to the word.
  const pressed = new Map(); // pointer id -> the part under the word, and where it was pressed
  let swallow = 0;           // until when the click of a part let go of over a word is ignored
  for (const el of document.querySelectorAll('.line, .words a, .words button')) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.ctrlKey) return;
      const at = [e.clientX, e.clientY], p = under(units(at), 0);
      if (p) pressed.set(e.pointerId, { p, at });
    });
  }
  function takeOff(e) {
    const w = pressed.get(e.pointerId);
    if (!w || Math.hypot(e.clientX - w.at[0], e.clientY - w.at[1]) < 5) return;
    pressed.delete(e.pointerId);
    if (holds(w.p)) return;
    grab(e, w.p, w.at);
    held.get(e.pointerId).word = true;
  }
  window.addEventListener('dragstart', (e) => e.preventDefault());
  window.addEventListener('click', (e) => {
    // a click from the keyboard has no count
    if (e.detail && performance.now() < swallow) { e.preventDefault(); e.stopPropagation(); }
    swallow = 0;
  }, true);

  function grab(e, p, at) {
    const [x, y] = units(at);
    try { bench.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers have nothing to capture */ }
    const caught = p.anim && rest(p); // stopped on its way somewhere
    p.anim = null;
    lift(p);
    const dx = x - p.x, dy = y - p.y, c = Math.cos(p.r * RAD), s = Math.sin(p.r * RAD);
    const lx = dx * c + dy * s, ly = dy * c - dx * s;
    // Held near its middle a part slides; held by an end it swings round behind the hand.
    const swing = p !== ring && Math.abs(lx) > p.w * (p === accent ? 0.24 : 0.2);
    held.set(e.pointerId, {
      p, dx, dy, caught, d: swing ? Math.hypot(dx, dy) : 0, la: Math.atan2(ly, lx) / RAD,
      sx: at[0], sy: at[1], t0: performance.now(), moved: false, trace: [],
    });
    bench.classList.add('holding');
    bench.style.cursor = 'grabbing';
    draw(p);
  }

  window.addEventListener('pointermove', (e) => {
    const was = trail.get(e.pointerId), now = [e.clientX, e.clientY];
    const mouse = e.pointerType === 'mouse';
    if (mouse || was) trail.set(e.pointerId, now);
    if (mouse) mouseAt = now;
    takeOff(e);
    const h = held.get(e.pointerId);
    if (h) { drag(h, e); return; }
    if (mouse && !held.size) hover(under(units(now), 2));
    if (!was || (was[0] === now[0] && was[1] === now[1]) || (mouse && e.buttons)) return;
    brush(units(was), units(now), 0.45);
  });

  function drag(h, e) {
    const p = h.p;
    if (!h.moved && Math.hypot(e.clientX - h.sx, e.clientY - h.sy) < 5) return;
    h.moved = true;
    took();
    const [x, y] = units([e.clientX, e.clientY]);
    if (!h.d) {
      p.x = x - h.dx;
      p.y = y - h.dy;
    } else {
      const vx = x - p.x, vy = y - p.y, len = Math.hypot(vx, vy);
      if (len > 1e-4) {
        p.x = x - (vx / len) * h.d;
        p.y = y - (vy / len) * h.d;
        p.r = Math.atan2(vy, vx) / RAD - h.la;
      }
    }
    draw(p);
    h.trace.push([performance.now(), p.x, p.y, p.r]);
    if (h.trace.length > 6) h.trace.shift();
  }

  function release(e) {
    if (e.pointerType !== 'mouse') trail.delete(e.pointerId);
    pressed.delete(e.pointerId);
    const h = held.get(e.pointerId);
    if (!h) return;
    held.delete(e.pointerId);
    const p = h.p, now = performance.now();
    if (!held.size) { bench.classList.remove('holding'); bench.style.cursor = ''; }
    if (h.word) swallow = now + 400;
    if (!h.moved) {
      if (e.type === 'pointerup' && now - h.t0 < 400) tap(p, h.caught || rest(p));
      if (h.caught && !p.anim) { took(); settle(p); }
      return;
    }
    const a = h.trace[0], b = h.trace[h.trace.length - 1], dt = (b[0] - a[0]) / 1000;
    const fast = dt > 0.02 && now - b[0] < 60 && Math.hypot(b[1] - a[1], b[2] - a[2]) / dt > 7;
    if (!fast || calm()) { settle(p); return; } // put down, it goes to the nearest place from where it is
    // The turn may have gone past half a circle between two samples.
    p.anim = { glide: true, vx: (b[1] - a[1]) / dt, vy: (b[2] - a[2]) / dt, vr: p === ring ? 0 : cap((b[3] - a[3] - Math.round((b[3] - a[3]) / 360) * 360) / dt, 540) };
    wake();
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('contextmenu', (e) => { if (held.size) e.preventDefault(); });

  // The cursor over a part. With less motion the part does not give way, so it gets an outline instead.
  function hover(p) {
    aim = p;
    bench.classList.toggle('near', !!p && !calm());
    if (!held.size) bench.style.cursor = p ? 'grab' : '';
    const shown = calm() ? p : null;
    if (hovered.p !== shown) mark(hovered, shown);
  }
  root.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    trail.delete(e.pointerId);
    hover(null);
  });
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { swallow = 0; }, true);

  // A tap turns a part. The ring has no turn.
  function tap(p, from) {
    if (p !== ring) turn(p, 45, from);
  }
  function turn(p, by, [x, y, r]) {
    took();
    send(p, [x, y, r + by], 190, 0, out);
  }

  function key(p, e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = e.shiftKey ? 2 : 0.5;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) {
      e.preventDefault();
      if (holds(p)) return;
      const [x, y, r] = rest(p);
      p.anim = null;
      p.x = x + d[0]; p.y = y + d[1]; p.r = r;
      [p.x, p.y] = landing(p);
      took();
      lift(p);
      draw(p);
      report(p);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      if (p === ring || holds(p)) return;
      lift(p);
      turn(p, e.shiftKey ? -15 : 15, rest(p));
      report(p);
    } else if (e.key === 'Escape') {
      p.el.blur();
    }
  }
  function report(p) {
    const [x, y, r] = rest(p);
    const num = (v) => String(Math.round(v * 10) / 10 || 0);
    sayEl.textContent = `x ${num(x)}, y ${num(-y)}` + (p === ring ? '' : `, ${Math.round(upright(r)) || 0} degrees`);
  }

  /* ---------- the words ---------- */

  const build = document.createElement('button');
  build.type = 'button';
  build.textContent = 'build';
  $('build').replaceWith(build);
  // plays an element's small animation once more
  const redraw = (el) => {
    if (calm()) return;
    el.classList.remove('drawn');
    void el.offsetWidth;
    el.classList.add('drawn');
  };
  build.addEventListener('animationend', () => build.classList.remove('drawn'));
  build.addEventListener('click', () => {
    redraw(build);
    if (keep()) redraw(idEl);
    sayEl.textContent = '';
    stood = false;
    awaited = '';
    auto = !calm();
    turns();
    arrange(next(), { then: () => { sayEl.textContent = finalId(); idle(HOLD); } });
  });
  $('about').hidden = false;
  idEl.hidden = false;

  /* ---------- begin ---------- */

  // The page can be opened on one thing by its id. The address does not keep it.
  function asked() {
    const id = location.hash.slice(1);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    const f = GEO.find(id);
    awaited = '';
    if (!f && !solid && /^[0-9a-f]{7}$/.test(id)) look(id);
    return f;
  }
  function show(f) {
    keep();
    stay();
    stood = true;
    arrange(f);
  }
  // One this browser does not know may be someone else's. The page goes on until it is found, and a visitor who
  // has begun something by then is left to it.
  function look(id) {
    awaited = id;
    GEO.hear().then((list) => {
      const f = list.find((other) => other.id === id);
      if (f && awaited === id && !held.size) show(f);
    }, () => {});
  }
  window.addEventListener('hashchange', () => {
    const f = asked();
    if (f) show(f);
  });

  window.addEventListener('resize', () => {
    const was = tall;
    measure();
    if (was !== tall) {
      // on a tall screen everything stands a unit and a half higher, seen from the middle
      const dy = tall ? -1.5 : 1.5;
      for (const p of parts) {
        p.y += dy;
        if (p.anim) for (const c of ['from', 'to']) if (p.anim[c]) p.anim[c] = [p.anim[c][0], p.anim[c][1] + dy, p.anim[c][2]];
      }
      if (fig && fig.tall && !own && !held.size) arrange(fig, { instant: true, then: building || undefined });
    }
    measure(parts.map(rest));
    for (const m of [focused, hovered]) mark(m, m.p);
    parts.forEach(draw);
  });

  measure();
  const others = THINGS.filter((f) => f.id !== GEO.get('last'));
  const wanted = asked();
  // A visit opens on the cap, a page loaded again on something else.
  const first = wanted || (begins ? THINGS[0] : others[Math.floor(Math.random() * others.length)]);
  // A thing asked for by its id is left standing.
  if (wanted) { auto = false; stood = true; }
  turns();
  // Loaded again, the page goes on from where it stopped. It does not open on the name.
  const left = GEO.get('at');
  const usable = GEO.valid(left) && left.id !== NAME.id;
  const theirs = usable && !wanted && tab.get();
  if (theirs || (usable && !begins && !calm())) {
    measure(left.p);
    left.p.forEach(([x, y, r], i) => { parts[i].x = x; parts[i].y = y; parts[i].r = r; });
    restack((left.order || NAME.order).map((i) => parts[i]));
    parts.forEach(draw);
    if (theirs) {
      // left as the visitor's own, in this tab: it stands as it was
      fig = THINGS.find((f) => f.id === left.id) || null;
      own = true;
      moved = theirs === 'moved';
      auto = false;
      turns();
    } else {
      // unless a visitor was quicker
      setTimeout(() => { if (!fig && !held.size && !moved && (auto || wanted)) arrange(first, { then: () => idle(FIRST) }); }, 260);
    }
  } else {
    arrange(first, { instant: true, then: () => idle(FIRST) });
  }
  writeId();
})();
