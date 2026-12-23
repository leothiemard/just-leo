/* Pictures of things on ruled sheets of square cells, for the gallery and the page behind it. */
const WALL = (() => {
  'use strict';

  const { solid, BARS, KINDS, bounds } = GEO;
  const SPIN = [-35, 50, 25, -60, 40, -25, 0, 70]; // how far each part turns as it drops out of a picture
  const root = document.documentElement;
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

  /* ---------- the sheets ---------- */

  const sheets = [];

  // A sheet on the page's own list. hang() adds a cell with the picture and its id, and gives back its pieces.
  function sheet(wall) {
    const one = { wall, arts: [] };
    sheets.push(one);
    return {
      clear() { wall.textContent = ''; one.arts = []; },
      hang(f) {
        const li = document.createElement('li'), a = document.createElement('a'), art = picture(f);
        const id = document.createElement('span');
        id.className = 'id';
        id.textContent = f.id;
        a.append(art, id);
        li.append(a);
        one.arts.push(art);
        wall.append(li);
        let timer = 0;
        // the picture falls out of its cell, or comes back up
        const drop = (away) => {
          clearTimeout(timer);
          li.classList.add('moving');
          timer = setTimeout(() => li.classList.remove('moving'), 1000);
          li.classList.toggle('gone', away);
          art.drop(away);
        };
        return { li, a, id, drop };
      },
    };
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
    for (const { wall, arts } of sheets) {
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
  }
  // The rows can bring a scroll bar, and that takes its room from them: then they are laid once more.
  // Not when there is more room again: smaller rows may do without the bar, and it would come and go for good.
  const again = () => { if (root.clientWidth < W) lay(); };
  function fit() {
    lay();
    again();
  }

  window.addEventListener('resize', fit);
  // a bar with a style of its own takes its room a moment later
  new ResizeObserver(() => requestAnimationFrame(again)).observe(root);

  return { sheet, fit };
})();
