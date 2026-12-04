import { emptyProgress, transition } from '../n3-progress-engine.mjs';

export function progressApi(banks) {
  return async (request, env) => {
    const reply = (body, status = 200) => Response.json(body, {
      status, headers: { 'cache-control': 'no-store' }
    });
    const user = request.headers.get('oai-authenticated-user-id');
    if (!user) return reply({ error: 'Sign-in required' }, 401);
    if (!env?.DB) return reply({ error: 'Progress storage unavailable' }, 503);
    const getRow = () => env.DB.prepare('SELECT revision, state FROM n3_progress WHERE user_id = ?').bind(user).first();
    const stateFrom = (row) => row ? JSON.parse(row.state) : emptyProgress();
    if (request.method === 'GET') return reply(stateFrom(await getRow()));
    if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ error: 'Origin mismatch' }, 403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'JSON required' }, 415);
    const input = await request.json().catch(() => null);
    if (!input || typeof input.version !== 'string' || !Object.hasOwn(banks, input.version) || !['open','answer','next','skip'].includes(input.type)
        || (input.type !== 'open' && (typeof input.id !== 'string' || input.id.length > 40))
        || (input.type === 'answer' && ![0,1,2,3].includes(input.choice))) {
      return reply({ error: 'Invalid action' }, 400);
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await getRow();
      const progress = stateFrom(row);
      const previous = JSON.stringify(progress);
      transition(progress, input.version, input, banks[input.version]);
      const state = JSON.stringify(progress);
      if (state === previous) return reply(progress);
      const write = row
        ? await env.DB.prepare('UPDATE n3_progress SET revision = revision + 1, state = ? WHERE user_id = ? AND revision = ?')
            .bind(state, user, row.revision).run()
        : await env.DB.prepare('INSERT OR IGNORE INTO n3_progress (user_id, revision, state) VALUES (?, 1, ?)')
            .bind(user, state).run();
      if (write.meta.changes === 1) return reply(progress);
    }
    return reply({ error: 'Please retry' }, 409);
  };
}
