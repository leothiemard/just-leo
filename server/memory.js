// The few Redis commands the store uses, kept in memory. For the preview server and the tests: it forgets everything
// when it stops, and lets nothing run out.

export function memory() {
  const all = new Map();
  const hash = (key) => { if (!all.has(key)) all.set(key, new Map()); return all.get(key); };
  const commands = {
    SET: (key, value, ...options) => { if (options.includes('NX') && all.has(key)) return null; all.set(key, value); return 'OK'; },
    INCR: (key) => { all.set(key, Number(all.get(key) ?? 0) + 1); return all.get(key); },
    HGET: (key, field) => hash(key).get(field) ?? null,
    HSET: (key, field, value) => { hash(key).set(field, value); return 1; },
    HSETNX: (key, field, value) => { if (hash(key).has(field)) return 0; hash(key).set(field, value); return 1; },
    HDEL: (key, field) => Number(hash(key).delete(field)),
    HEXISTS: (key, field) => Number(hash(key).has(field)),
    HLEN: (key) => hash(key).size,
    HGETALL: (key) => [...hash(key)].flat(),
  };
  return async (list) => list.map(([name, ...rest]) => commands[name](...rest));
}
