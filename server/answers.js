// What the two addresses under /api answer. A visitor pushes a piece and it waits; the public list has only what
// was let through at /review.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import '../site/shape.js';
import { LIMIT, store } from './store.js';

const { places, bounds, hash } = SHAPE;
const MOST = 40;     // units a piece may be wide or high: it still fits a phone
const LONG = 2000;   // characters of a request

const say = (status, body, cache = 'no-store') => Response.json(body, { status, headers: { 'Cache-Control': cache } });

async function json(request) {
  // A page of another site cannot send this type without asking first, and it is never told yes.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return null;
  const text = await request.text();
  if (text.length > LONG) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function fits(p) {
  if (!places(p) || p.flat().some((v) => Math.abs(v) > 1000)) return false;
  const { w, h } = bounds(p);
  return w <= MOST && h <= MOST;
}

// Pushes are counted by visitor without keeping an address: only a code made from it, which runs out after a day.
// The last half of an IPv6 address is the visitor's own to change, so it is left out.
function visitor(request, secret) {
  const address = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const part = address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
  return createHmac('sha256', secret).update(part).digest('hex').slice(0, 24);
}

function same(a, b) {
  const digest = (s) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

// run: see store.js. secret: anything only the server knows. reviewKey: what opens /review.
export function answers({ run, prefix, secret, reviewKey }) {
  const pieces = run && store(run, prefix);

  // Without a database, or with one that does not answer, the pages do without: they never wait for this.
  const guarded = (answer) => async (request) => {
    if (!pieces) return say(503, { error: 'no database' });
    try {
      return await answer(request);
    } catch (error) {
      console.error(error);
      return say(503, { error: 'the database does not answer' });
    }
  };
  const reviewed = (answer) => guarded((request) => {
    const given = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    return reviewKey && given && same(given, reviewKey) ? answer(request) : say(401, { error: 'wrong key' });
  });

  return {
    pieces: {
      // The answer is kept close to the visitors for a minute, and for a day in case the database is away.
      GET: guarded(async () => say(200,
        (await pieces.list('public')).slice(0, LIMIT.shown).map(({ id, p }) => ({ id, p })),
        'public, s-maxage=60, stale-while-revalidate=600, stale-if-error=86400')),

      POST: guarded(async (request) => {
        const p = (await json(request))?.p;
        if (!fits(p)) return say(400, { error: 'not a piece' });
        if (!await pieces.count(visitor(request, secret))) return say(429, { error: 'enough for today' });
        const id = hash(p);
        return await pieces.add(id, p) ? say(202, { id }) : say(503, { error: 'too many are waiting' });
      }),
    },

    review: {
      GET: reviewed(async () => {
        const [waiting, shown] = await Promise.all([pieces.list('waiting'), pieces.list('public')]);
        return say(200, { waiting, public: shown });
      }),

      POST: reviewed(async (request) => {
        const { id, to } = await json(request) ?? {};
        return await pieces.move(String(id), to) ? say(200, { id, to }) : say(400, { error: 'no such piece' });
      }),
    },
  };
}
