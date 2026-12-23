/* The gallery: what the visitor made, newest first, then what others pushed, then everything the eight parts can be. */
(() => {
  'use strict';

  const { solid, THINGS, NAME } = GEO;
  const PATIENCE = 300; // ms a first visit waits for what others pushed
  const sheet = WALL.sheet(document.getElementById('wall'));
  const say = document.getElementById('say');
  const page = './' + (solid ? '?solid' : '');
  document.getElementById('home').href = page;
  document.getElementById('close').href = page;

  // The way to the page that sends and gets pieces. Nothing here depends on it: any failure is only "no".
  const ask = async (options) => fetch('/api/pieces', { signal: AbortSignal.timeout(10_000), ...options });

  const up = new Set(); // the ids that hang here
  function hang(f) {
    const cell = sheet.hang(f);
    up.add(f.id);
    cell.a.href = page + '#' + f.id;
    if (location.hash === '#' + f.id) cell.id.classList.add('now');
    return cell;
  }

  /* ---------- what others pushed ---------- */

  const word = (text) => {
    const el = document.createElement('span');
    el.className = 'state';
    el.textContent = text;
    return el;
  };

  let others = GEO.others(); // as this browser last heard it
  let linked = true;         // the page can be opened on them: it finds them in what is stored
  const heard = solid ? Promise.resolve() : ask()
    .then((answer) => (answer.ok ? answer.json() : Promise.reject(answer.status)))
    .then((list) => {
      linked = GEO.set('others', list);
      others = Array.isArray(list) ? list.filter(GEO.valid) : [];
    })
    .catch(() => {}); // then what was heard before will do

  // Those that do not hang here yet.
  function hangOthers() {
    letThrough();
    for (const f of others) {
      if (up.has(f.id)) continue;
      const { a } = hang(f);
      if (!linked) a.removeAttribute('href');
      a.append(word('merged'));
    }
  }

  /* ---------- what the visitor made ---------- */

  let own = [];

  // One press gives a copy away. It hangs here for everyone once it has been let through.
  function pusher(f, cell) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'state';
    const offer = (text, over) => {
      button.textContent = text;
      button.setAttribute('aria-label', `${text} ${f.id}`);
      // not taken away, nor really disabled: it may have the keyboard
      if (over) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
    };
    offer('push', false);
    button.addEventListener('click', async () => {
      if (button.hasAttribute('aria-disabled')) return;
      offer('pushed', true);
      cell.li.classList.add('sent');
      const status = await ask({ method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p: f.p }) })
        .then((answer) => answer.status, () => 0);
      if (status === 202) {
        f.sent = true;
        GEO.send(f.id);
      } else {
        cell.li.classList.remove('sent');
        if (status === 400) offer('too big', true);
        else if (status === 429) offer('limit', true); // enough for a day
        else offer('retry', false);
      }
      say.textContent = `${button.textContent} ${f.id}`;
    });
    return button;
  }

  // Its own word changes once it hangs here for everyone.
  function letThrough() {
    for (const { id, li } of own) {
      const state = li.querySelector('.state');
      if (state && others.some((f) => f.id === id)) state.replaceWith(word('merged'));
    }
  }

  function hangOwn(f) {
    const cell = hang(f);
    own.push({ id: f.id, li: cell.li });
    if (f.sent) cell.li.append(word('pushed'));
    else if (!solid) cell.li.append(pusher(f, cell));

    const off = document.createElement('button');
    off.type = 'button';
    off.className = 'off';
    const undo = document.createElement('span');
    undo.textContent = 'Undo';
    off.append(undo);
    off.setAttribute('aria-label', 'Remove ' + f.id);
    let away = false;
    // It is removed at once. The empty cell stays until the page is left, to bring it back from.
    off.addEventListener('click', () => {
      away = !away;
      if (away) GEO.drop(f.id); else GEO.restore(f);
      cell.drop(away);
      if (away) cell.a.removeAttribute('href'); else cell.a.href = page + '#' + f.id;
      off.setAttribute('aria-label', away ? 'Undo, bring back ' + f.id : 'Remove ' + f.id);
    });
    cell.li.append(off);
  }

  /* ---------- all of it ---------- */

  // Come to from one thing, the page opens where that thing hangs.
  function open() {
    const now = document.querySelector('.wall .now');
    if (now) now.closest('li').scrollIntoView({ block: 'center' });
  }

  function show() {
    sheet.clear();
    up.clear();
    own = [];
    for (const f of GEO.kept()) hangOwn(f);
    hangOthers();
    for (const f of [...THINGS, NAME]) hang(f);
    WALL.fit();
  }

  // The page hangs at once with what this browser heard before, so that the browser finds its place again. What is new
  // since then goes to the end, where it moves nothing, and hangs in its place the next time.
  // Only a first visit, which has no place to find and has heard nothing yet, waits a moment to have it in its place.
  const first = !solid && !GEO.get('others') && performance.getEntriesByType('navigation')[0]?.type === 'navigate';
  const begin = () => { show(); open(); };
  const hung = first ? Promise.race([heard, new Promise((done) => setTimeout(done, PATIENCE))]).then(begin) : begin();
  Promise.all([heard, hung]).then(() => { hangOthers(); WALL.fit(); });

  // Come back to with the browser's own button, the page may be as it was left.
  window.addEventListener('pageshow', (e) => { if (e.persisted) show(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') location.href = page; });
})();
