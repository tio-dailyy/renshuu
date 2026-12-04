import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
const read = (file) => readFile(join(root, file), 'utf8');
const routes = {
  'n3-latihan.html': 'text/html; charset=utf-8',
  'n3.css': 'text/css; charset=utf-8',
  'n3-icon.svg': 'image/svg+xml',
  'n3-latihan-v2-data.js': 'text/javascript; charset=utf-8',
  'n3-latihan-v3-data.js': 'text/javascript; charset=utf-8',
  'n3-progress-engine.mjs': 'text/javascript; charset=utf-8'
};
const files = {};
for (const [path, type] of Object.entries(routes)) {
  files['/' + path] = { type, body: await read(path) };
}

const quiz = files['/n3-latihan.html'];
const v1 = JSON.parse(quiz.body.match(/<script type="application\/json" id="quiz-data">([\s\S]*?)<\/script>/)[1]);
quiz.body = quiz.body.replace('<body>', '<body data-cloud-progress>')
    .replace('class="brand" href="index.html"', 'class="brand" href="/n3-latihan.html"');
const engine = files['/n3-progress-engine.mjs'].body.replace(/^export /gm, '');
const api = (await read('progress-server/api.mjs')).replace(/^import .*\n/m, '').replace(/^export /gm, '');
const v2 = files['/n3-latihan-v2-data.js'].body;
const v3 = files['/n3-latihan-v3-data.js'].body;
const worker = `${engine}
${api}
${v2}
${v3}
const serveProgress = progressApi({ '1': ${JSON.stringify(v1.questions)}, '2': version2Bank.questions, '3': version3Bank.questions });
const files = ${JSON.stringify(files)};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/n3-progress') {
      try {
        return await serveProgress(request, env);
      } catch (error) {
        console.error('Unable to access progress storage', error.message);
        return Response.json({ error: 'Progress storage unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } });
      }
    }
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
    const asset = files[url.pathname === '/' ? '/n3-latihan.html' : url.pathname];
    if (!asset) return new Response('Not found', { status: 404 });
    return new Response(asset.body, {
      headers: { 'content-type': asset.type, 'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' }
    });
  }
};
`;
await mkdir(join(dist, 'server'), { recursive: true });
await writeFile(join(dist, 'server/index.js'), worker);
