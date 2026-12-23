/* The gallery: what the visitor made, newest first, then everything the eight parts can be. */
(() => {
  'use strict';

  const { solid, BARS, KINDS, THINGS, NAME, bounds } = GEO;
  const PAD = 4; // room around a picture for the soft edge of a turned part
  const root = document.documentElement;
  const wall = document.getElementById('wall');
  const home = document.getElementById('home');
  const page = './' + (solid ? '?solid' : '');
  home.href = page;
  document.body.classList.add(solid ? 'solid' : 'cut');

  const div = (name) => { const el = document.createElement('div'); el.className = name; return el; };

  /* ---------- one picture ---------- */

  function picture(f) {
    const art = div('art'), ink = div('ink'), over = div('over');
    const els = KINDS.map((kind) => div('part ' + kind));
    if (solid) {
      ink.append(...f.order.map((i) => els[i]));
    } else {
      ink.append(...els.slice(0, BARS + 1), div('tint a'), div('tint b'));
      over.append(els[BARS + 1]);
    }
    art.append(ink, over);
    const b = bounds(f.p);
    // In the middle of its room, on whole pixels. Everything has the same unit, unless it is too big for that.
    art.fit = (unit, left, top, w, h) => {
      const u = Math.max(2, Math.min(unit, 2 * Math.floor(Math.min(w / b.w, h / b.h) / 2)));
      const x0 = Math.round(-b.x0 * u), y0 = Math.round(-b.y0 * u);
      const aw = x0 + Math.round(b.x1 * u), ah = y0 + Math.round(b.y1 * u);
      art.style.width = aw + 'px';
      art.style.height = ah + 'px';
      art.style.left = left + Math.round((w - aw) / 2) + 'px';
      art.style.top = top + Math.round((h - ah) / 2) + 'px';
      GEO.scale(art, u);
      f.p.forEach(([x, y, r], i) => { els[i].style.transform = GEO.pose(PAD + x0 + x * u, PAD + y0 + y * u, r); });
    };
    return art;
  }

  /* ---------- the wall ---------- */

  let arts = [];
  const gone = new Set(); // taken down, but still there until the page is left

  function hang(f, own) {
    const li = document.createElement('li'), a = document.createElement('a'), art = picture(f);
    const id = document.createElement('span');
    id.className = 'id' + (location.hash === '#' + f.id ? ' now' : '');
    id.textContent = f.id;
    a.href = page + '#' + f.id;
    a.append(art, id);
    li.append(a);
    arts.push(art);
    if (own) {
      const off = document.createElement('button');
      off.type = 'button';
      off.className = 'off';
      off.append(document.createElement('span'));
      off.setAttribute('aria-label', 'Remove ' + f.id);
      off.addEventListener('click', () => {
        const away = !gone.delete(f.id);
        if (away) gone.add(f.id);
        li.classList.toggle('gone', away);
        if (away) a.removeAttribute('href'); else a.href = page + '#' + f.id;
        off.setAttribute('aria-label', (away ? 'Restore ' : 'Remove ') + f.id);
      });
      li.append(off);
    }
    wall.append(li);
  }

  // A sheet of square cells: two across on a phone, more as the window widens.
  let W = 0;
  function lay() {
    W = root.clientWidth;
    const t = Math.min(1, Math.max(0, (W - 390) / 1050));
    const between = (a, b) => Math.round(a + (b - a) * t);
    const m = Math.round(Math.min(44, Math.max(20, W * 0.03)));
    const set = (k, v) => root.style.setProperty(k, v + 'px');
    const room = W - 2 * m - 1;
    const n = Math.max(2, Math.round(room / 320));
    const cell = Math.floor(room / n), inset = between(12, 18), foot = inset + 22;
    set('--m', m);
    set('--pad', PAD);
    set('--top', between(40, 56));
    set('--cell', cell);
    set('--in', inset);
    root.style.setProperty('--n', n);
    // thirteen units fit across a cell; only the name, at seventeen, is drawn smaller
    const unit = Math.max(4, 2 * Math.floor((cell - 2 * inset) / 13 / 2));
    for (const art of arts) art.fit(unit, inset, inset, cell - 2 * inset - 1, cell - inset - foot - 1);
    // empty cells close the last row
    for (const el of wall.querySelectorAll('.blank')) el.remove();
    for (let i = arts.length; i % n; i++) {
      const li = document.createElement('li');
      li.className = 'blank';
      li.setAttribute('aria-hidden', 'true');
      wall.append(li);
    }
  }
  // The rows can bring a scroll bar, and that takes its room from them: then they are laid once more.
  // Not when there is more room again: smaller rows may do without the bar, and it would come and go for good.
  const again = () => { if (root.clientWidth < W) lay(); };
  function fit() {
    lay();
    again();
  }

  function show() {
    wall.textContent = '';
    arts = [];
    gone.clear();
    for (const f of GEO.kept()) hang(f, true);
    for (const f of [...THINGS, NAME]) hang(f, false);
    fit();
  }
  show();
  // Come to from one thing, the page opens where that thing hangs.
  const now = wall.querySelector('.now');
  if (now) now.closest('li').scrollIntoView({ block: 'center' });

  window.addEventListener('resize', fit);
  // a bar with a style of its own takes its room a moment later
  new ResizeObserver(() => requestAnimationFrame(again)).observe(root);
  window.addEventListener('pagehide', () => { if (gone.size) GEO.drop(gone); });
  // Come back to with the browser's own button, the page may be as it was left.
  window.addEventListener('pageshow', (e) => { if (e.persisted) show(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') location.href = page; });
})();
