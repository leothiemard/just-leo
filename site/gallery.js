/* The gallery: what the visitor made, newest first, then everything the eight parts can be. */
(() => {
  'use strict';

  const { solid, BARS, KINDS, THINGS, NAME, bounds } = GEO;
  const SPIN = [-35, 50, 25, -60, 40, -25, 0, 70]; // how far each part turns as it drops out of a picture
  const root = document.documentElement;
  const wall = document.getElementById('wall');
  const home = document.getElementById('home');
  const page = './' + (solid ? '?solid' : '');
  home.href = page;
  document.getElementById('close').href = page;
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
    // Taken down, the parts lie below the cell, each turned its own way.
    let last = null, down = false;
    // In the middle of its room, on whole pixels. Everything has the same unit, unless it is too big for that.
    art.fit = (...room) => {
      last = room;
      const [unit, left, top, w, h] = room;
      const u = Math.max(2, Math.min(unit, 2 * Math.floor(Math.min(w / b.w, h / b.h) / 2)));
      const x0 = Math.round(-b.x0 * u), y0 = Math.round(-b.y0 * u);
      const aw = x0 + Math.round(b.x1 * u), ah = y0 + Math.round(b.y1 * u);
      const ox = left + Math.round((w - aw) / 2) + x0, oy = top + Math.round((h - ah) / 2) + y0;
      const fall = down ? top + h + 3 * u : 0;
      GEO.scale(art, u);
      f.p.forEach(([x, y, r], i) => { els[i].style.transform = GEO.pose(ox + x * u, oy + y * u + fall, r + (down ? SPIN[i] : 0)); });
    };
    f.p.map((c, i) => [c[1], i]).sort((p, q) => q[0] - p[0]).forEach(([, i], k) => {
      els[i].style.setProperty('--wait', k * 35 + 'ms');
      els[i].style.setProperty('--back', (els.length - 1 - k) * 20 + 'ms');
    });
    art.drop = (away) => { down = away; art.fit(...last); };
    return art;
  }

  /* ---------- the wall ---------- */

  let arts = [];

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
      const undo = document.createElement('span');
      undo.textContent = 'Undo';
      off.append(undo);
      off.setAttribute('aria-label', 'Remove ' + f.id);
      let away = false, timer = 0;
      // It is removed at once. The empty cell stays until the page is left, to bring it back from.
      off.addEventListener('click', () => {
        away = !away;
        if (away) GEO.drop(f.id); else GEO.restore(f);
        clearTimeout(timer);
        li.classList.add('moving');
        timer = setTimeout(() => li.classList.remove('moving'), 1000);
        li.classList.toggle('gone', away);
        art.drop(away);
        if (away) a.removeAttribute('href'); else a.href = page + '#' + f.id;
        off.setAttribute('aria-label', away ? 'Undo, bring back ' + f.id : 'Remove ' + f.id);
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
    const m = Math.round(Math.min(44, Math.max(20, window.innerWidth * 0.03)));
    const set = (k, v) => root.style.setProperty(k, v + 'px');
    const room = W - 2 * m - 1;
    const n = Math.max(2, Math.round(room / 320));
    const cell = Math.floor(room / n), inset = between(12, 18), foot = inset + 22;
    set('--m', m);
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
  // Come back to with the browser's own button, the page may be as it was left.
  window.addEventListener('pageshow', (e) => { if (e.persisted) show(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') location.href = page; });
})();
