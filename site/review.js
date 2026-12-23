/* The page behind the gallery: what visitors pushed. A pending thing is merged, and hangs in the gallery for everyone,
   or closed; a pushed one can be taken down again. The key that opens it is kept in this browser. */
(() => {
  'use strict';

  const form = document.getElementById('key'), word = document.getElementById('word'), wrong = document.getElementById('wrong');
  const sheets = document.getElementById('sheets');
  const waiting = WALL.sheet(document.getElementById('waiting'));
  const shown = WALL.sheet(document.getElementById('public'));
  let key = GEO.get('key');

  const ask = async (options) => fetch('/api/review', { ...options, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' } });
  const move = (id, to) => ask({ method: 'POST', body: JSON.stringify({ id, to }) }).then((answer) => answer.ok, () => false);

  // The words under a picture each send it somewhere. After that the only word is the one that brings it back.
  function hang(sheet, f, home, ways) {
    const cell = sheet.hang(f);
    const offer = (names) => {
      for (const el of cell.li.querySelectorAll('.state')) el.remove();
      const buttons = Object.entries(names).map(([name, to]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'state';
        button.textContent = name;
        button.setAttribute('aria-label', `${name} ${f.id}`);
        button.addEventListener('click', async () => {
          button.disabled = true;
          const done = await move(f.id, to);
          button.disabled = false;
          if (!done) { button.textContent = 'retry'; return; }
          cell.drop(to !== home);
          offer(to === home ? ways : { undo: home })[0].focus();
        });
        return button;
      });
      cell.li.append(...buttons);
      return buttons;
    };
    offer(ways);
  }

  async function open() {
    const answer = await ask().catch(() => null);
    const lists = answer?.ok ? await answer.json() : null;
    sheets.hidden = !lists;
    form.hidden = Boolean(lists);
    if (!lists) {
      wrong.textContent = answer?.status === 401 ? 'wrong key' : 'no answer';
      return;
    }
    GEO.set('key', key);
    waiting.clear();
    shown.clear();
    for (const f of lists.waiting) hang(waiting, f, 'waiting', { merge: 'public', close: 'refused' });
    for (const f of lists.public) hang(shown, f, 'public', { revert: 'refused' });
    document.getElementById('waiting-name').textContent = lists.waiting.length ? 'pending' : 'nothing pending';
    WALL.fit();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    key = word.value.trim();
    open();
  });
  if (key) open(); else form.hidden = false;
})();
