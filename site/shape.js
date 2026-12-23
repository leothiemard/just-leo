/* What an arrangement of the eight parts is: their sizes, the room it takes, and its id.
   The pages load this first. The server imports the same file, so both give a picture the same id. */
(() => {
  'use strict';

  const RAD = Math.PI / 180;
  const BARS = 6;
  const KINDS = [...Array(BARS).fill('bar'), 'ring', 'accent'];
  const N = KINDS.length;
  const SIZE = { bar: [4, 1], ring: [5, 5], accent: [2.1, 0.8] };

  // Eight places [x, y, turn], and nothing else.
  const places = (p) => Array.isArray(p) && p.length === N && p.every((c) => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite));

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
  // The order counts too where one is given: in the solid version, where parts cover each other.
  function hash(p, order) {
    const b = bounds(p);
    const place = (v) => (Math.round(v * 100 + 1e-4) / 100).toFixed(2); // the nudge keeps halves from falling either way
    const lines = p.map(([x, y, r], i) => {
      const turn = KINDS[i] === 'ring' ? '' : ' ' + (Math.round(((r % 180) + 180) % 180) % 180);
      return `${KINDS[i]} ${place(x - b.x0)} ${place(y - b.y0)}${turn}`;
    });
    return sha1(order ? 'solid\n' + order.map((i) => lines[i]).join('\n') : lines.sort().join('\n')).slice(0, 7);
  }

  globalThis.SHAPE = { RAD, BARS, KINDS, N, SIZE, places, bounds, hash };
})();
