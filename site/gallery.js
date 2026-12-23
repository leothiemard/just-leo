/* The gallery: what the visitor made, newest first, then what others pushed, then everything the eight parts can be. */
(() => {
  'use strict';

  const { solid, THINGS, NAME } = GEO;
  const PATIENCE = 300; // ms the page waits for what others pushed, before it hangs the rest without
  const sheet = WALL.sheet(document.getElementById('wall'));
  const page = './' + (solid ? '?solid' : '');
  document.getElementById('home').href = page;
  document.getElementById('close').href = page;

  // The way to the page that sends and gets pieces. Nothing here depends on it: any failure is only "no".
  const ask = async (options) => fetch('/api/pieces', { signal: AbortSignal.timeout(10_000), ...options });

  function hang(f) {
    const cell = sheet.hang(f);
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

  let others = null; // not heard yet
  const heard = solid ? Promise.resolve([]) : ask()
    .then((answer) => (answer.ok ? answer.json() : Promise.reject(answer.status)))
    .then((list) => (GEO.set('others', list), Array.isArray(list) ? list.filter(GEO.valid) : []))
    .catch(() => GEO.others());

  function hangOthers() {
    letThrough();
    for (const f of others) if (!own.some(({ id }) => id === f.id)) hang(f).a.append(word('pushed'));
  }

  /* ---------- what the visitor made ---------- */

  let own = [];

  // One press gives a copy away. It hangs here for everyone once it has been let through.
  function pusher(f, cell) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'state';
    const say = (text, label, over) => {
      button.textContent = text;
      button.setAttribute('aria-label', `${label} ${f.id}`);
      // not taken away, nor really disabled: it may have the keyboard
      if (over) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
    };
    say('push', 'Push', false);
    button.addEventListener('click', async () => {
      if (button.hasAttribute('aria-disabled')) return;
      say('pending', 'Pending:', true);
      cell.li.classList.add('sent');
      const status = await ask({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p: f.p }) })
        .then((answer) => answer.status, () => 0);
      if (status === 202) {
        f.sent = true;
        GEO.send(f.id);
        return;
      }
      cell.li.classList.remove('sent');
      if (status === 400) say('too big', 'Too big to push:', true);
      else if (status === 429) say('tomorrow', 'Enough for today, push tomorrow:', true);
      else say('retry', 'That did not work. Push again:', false);
    });
    return button;
  }

  // Its own word changes once it hangs here for everyone.
  function letThrough() {
    for (const { id, li } of own) {
      const state = li.querySelector('.state');
      if (state && others.some((f) => f.id === id)) state.replaceWith(word('pushed'));
    }
  }

  function hangOwn(f) {
    const cell = hang(f);
    own.push({ id: f.id, li: cell.li });
    if (f.sent) cell.li.append(word('pending'));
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
    own = [];
    for (const f of GEO.kept()) hangOwn(f);
    if (others) hangOthers();
    for (const f of [...THINGS, NAME]) hang(f);
    WALL.fit();
  }

  // Heard in time, what others pushed hangs before the things. Later it goes to the end, so that nothing on the page moves.
  const late = new Promise((done) => setTimeout(done, PATIENCE));
  Promise.race([heard.then((list) => { others = list; }), late]).then(() => {
    const inTime = others;
    show();
    open();
    if (!inTime) heard.then(() => { hangOthers(); WALL.fit(); });
  });

  // Come back to with the browser's own button, the page may be as it was left.
  window.addEventListener('pageshow', (e) => { if (e.persisted) show(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') location.href = page; });
})();
