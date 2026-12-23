/* The page behind the gallery: what visitors pushed. A pending thing is merged, and hangs in the gallery for everyone,
   or closed; a merged one can be taken down again. The key that opens it is kept in this browser. */
(() => {
  'use strict';

  const form = document.getElementById('key'), word = document.getElementById('word'), wrong = document.getElementById('wrong');
  const sheets = document.getElementById('sheets');
  const waiting = WALL.sheet(document.getElementById('waiting'));
  const shown = WALL.sheet(document.getElementById('public'));
  let key = GEO.get('key');

  const ask = async (options) => fetch('/api/review', { ...options, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' } });
  const move = (id, to) => ask({ method: 'POST', body: JSON.stringify({ id, to }) }).then((answer) => answer.ok, () => false);

  // The words under a picture each send it somewhere. After that it says where it went, beside the word that brings it back.
  function hang(sheet, f, home, ways) {
    const cell = sheet.hang(f);
    const word = (tag, text) => {
      const el = document.createElement(tag);
      el.className = 'state';
      el.textContent = text;
      return el;
    };
    function offer(names, said) {
      for (const el of cell.li.querySelectorAll('.state')) el.remove();
      if (said) cell.li.append(word('span', said));
      const buttons = Object.entries(names).map(([name, [to, then]]) => {
        const button = word('button', name);
        button.type = 'button';
        button.setAttribute('aria-label', `${name} ${f.id}`);
        button.addEventListener('click', async () => {
          for (const b of buttons) b.disabled = true;
          const done = await move(f.id, to);
          for (const b of buttons) b.disabled = false;
          if (!done) { button.textContent = 'retry'; return; }
          // refused, the picture falls out of its cell
          if ((to === 'refused') !== cell.li.classList.contains('gone')) cell.drop(to === 'refused');
          (to === home ? offer(ways) : offer({ undo: [home] }, then))[0].focus();
        });
        return button;
      });
      cell.li.append(...buttons);
      return buttons;
    }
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
    for (const f of lists.waiting) hang(waiting, f, 'waiting', { merge: ['public', 'merged'], close: ['refused', 'closed'] });
    for (const f of lists.public) hang(shown, f, 'public', { revert: ['refused', 'reverted'] });
    document.getElementById('waiting-name').textContent = lists.waiting.length ? 'pending' : 'nothing pending';
    document.getElementById('public-name').textContent = lists.public.length ? 'merged' : 'nothing merged';
    WALL.fit();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    key = word.value.trim();
    open();
  });
  if (key) open(); else form.hidden = false;
})();
