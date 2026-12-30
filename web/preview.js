import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { openPreview, previewIds, transact } from './local-db.js';

import { createClient } from '@supabase/supabase-js';
import { isReviewer } from './local-catalog.js';
const google = process.argv.includes('--google');
const root = google ? 'dist/' : '.private/v0/';
const port = Number(process.env.TALESAURUS_PORT || (google ? 52510 : 52508));
const host = '127.0.0.1:' + port;
const config = google ? (await import('../dist/config.js')).default : null;
if (google && (!config?.url || !config.key || !process.env.TALESAURUS_LOCAL_REVIEWER_ID)) {
  throw new Error('Set the Talesaurus project and local reviewer in .env.local.');
}
const verifier = google
  ? createClient(config.url, config.key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    })
  : null;
const db = google
  ? null
  : await openPreview(process.env.TALESAURUS_TEST === '1' ? undefined : '.private/v0-progress');
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  png: 'image/png',
  ico: 'image/x-icon',
  ttf: 'font/ttf',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain',
};
const server = createServer(async (req, res) => {
  const reply = (code, body = '', type = 'text/plain') => {
    res.writeHead(code, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  };
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
    return reply(403);
  const path = req.url.split('?')[0];
  try {
    if (google && path === '/config.js') {
      return reply(
        200,
        'export default ' + JSON.stringify({ ...config, localCatalog: true }) + ';',
        'text/javascript',
      );
    }
    if (google && path === '/catalog') {
      if (req.method !== 'GET') return reply(405);
      if (
        !(await isReviewer(
          req.headers.authorization,
          process.env.TALESAURUS_LOCAL_REVIEWER_ID,
          verifier.auth,
        ))
      )
        return reply(403);
      return reply(200, await readFile('.private/v0-catalog.json'), 'application/json');
    }
    if (!google && (path === '/catalog' || path === '/sync')) {
      const user = req.headers['x-preview-account'];
      if (!previewIds.includes(user)) return reply(403);
      if (path === '/catalog')
        return reply(200, await readFile('.private/v0-catalog.json'), 'application/json');
      if (req.method !== 'POST') return reply(405);
      let data = '';
      for await (const part of req) {
        data += part;
        if (data.length > 100000) return reply(413);
      }
      const result = await transact(db, user, JSON.parse(data));
      return reply(200, JSON.stringify(result), 'application/json');
    }
    const name = path === '/' ? 'index.html' : path.slice(1);
    const mime = types[name.split('.').at(-1)];
    if (!mime || !/^[a-zA-Z0-9][a-zA-Z0-9.+_-]*$/.test(name)) return reply(404);
    reply(200, await readFile(root + name), mime);
  } catch (err) {
    reply(err.code === 'ENOENT' ? 404 : 400);
  }
});
server.listen(port, '127.0.0.1', () => console.log('Talesaurus preview at http://' + host));
for (const sig of ['SIGTERM', 'SIGINT'])
  process.once(sig, async () => {
    server.close();
    await db?.close();
    process.exit(0);
  });
