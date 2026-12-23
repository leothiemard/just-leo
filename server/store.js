// The pieces visitors pushed, in three Redis hashes from id to piece: waiting, public and refused.
// A piece is { p, t, at }: its eight places, when it was pushed, and when it was last moved to another hash.
//
// `run(commands, together)` sends a list of Redis commands and gives back their results; `together` makes them one
// transaction. redis.js does it over the network, memory.js for the preview server and the tests.

const PLACES = ['waiting', 'public', 'refused'];
// Should someone fill up what waits, delete the key production:waiting in the database.
const LIMIT = { day: 24, waiting: 500 };

export function store(run, prefix) {
  const key = (name) => `${prefix}:${name}`;

  async function list(place) {
    const [flat] = await run([['HGETALL', key(place)]]);
    const found = [];
    for (let i = 0; i < flat.length; i += 2) found.push({ id: flat[i], ...JSON.parse(flat[i + 1]) });
    return found.sort((a, b) => b.at - a.at); // newest first
  }

  return {
    list,

    // One more push by this visitor. False when that is too many for a day.
    async count(who) {
      const counter = key('pushes:' + who);
      const [, n] = await run([['SET', counter, 0, 'EX', 86400, 'NX'], ['INCR', counter]], true);
      return n <= LIMIT.day;
    },

    // A piece that is known already is left where it is, also when it was refused. False when too many are waiting.
    async add(id, p) {
      const [waiting, shown, refused, many] = await run([...PLACES.map((place) => ['HEXISTS', key(place), id]), ['HLEN', key('waiting')]]);
      if (waiting || shown || refused) return true;
      if (many >= LIMIT.waiting) return false;
      const now = Date.now();
      await run([['HSETNX', key('waiting'), id, JSON.stringify({ p, t: now, at: now })]]);
      return true;
    },

    // False when there is no such piece.
    async move(id, to) {
      if (!PLACES.includes(to)) return false;
      const found = (await run(PLACES.map((place) => ['HGET', key(place), id]))).find(Boolean);
      if (!found) return false;
      await run([
        ['HSET', key(to), id, JSON.stringify({ ...JSON.parse(found), at: Date.now() })],
        ...PLACES.filter((place) => place !== to).map((place) => ['HDEL', key(place), id]),
      ], true);
      return true;
    },
  };
}
