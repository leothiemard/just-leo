// Upstash Redis over its REST API, which needs no client library: https://upstash.com/docs/redis/features/restapi

export function redis(url, token) {
  return async (commands, together = false) => {
    const answer = await fetch(url + (together ? '/multi-exec' : '/pipeline'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(5000),
    });
    const results = await answer.json();
    if (!answer.ok) throw new Error(`redis: ${answer.status} ${results.error ?? ''}`);
    for (const { error } of results) if (error) throw new Error('redis: ' + error);
    return results.map(({ result }) => result);
  };
}
