// Only the content-addressed assets of a whole grade belong under media/<grade>/.
// Book examples, progress and account identifiers never enter this bucket.
const SITE = 'https://vocab.pollos.us';
const GRADE = '(K|[1-9]|1[0-2])';
const OBJECT = new RegExp(`^/media/${GRADE}/[a-f0-9]{64}\\.(webp|mp3)$`);
const enc = new TextEncoder();
const cors = {
  'Access-Control-Allow-Origin': SITE,
  'Access-Control-Allow-Headers': 'Authorization',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Max-Age': '600',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'private, no-store',
};
const empty = (status) => new Response(null, { status, headers: cors });
// A link opens one grade only.
const grant = (grade, exp) => enc.encode(`talesaurus/media/${grade}/v1/${exp}`);

async function signingKey(env) {
  return crypto.subtle.importKey('raw', enc.encode(env.MEDIA_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

// An assigned account gets {"deck": [{...}], ...} and any other account gets null.
// The start of the answer is enough. The whole word list is never parsed here.
async function assigned(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let start = '';
  while (start.length < 32) {
    const { done, value } = await reader.read();
    if (done) break;
    start += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return /^\s*\{\s*"deck"\s*:\s*\[\s*\{/.test(start);
}

async function session(request, url, env) {
  const grade = url.searchParams.get('grade') ?? 'K';
  if (!new RegExp(`^${GRADE}$`).test(grade)) return empty(404);
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return empty(401);
  // Use the caller's token and the publishable key. The database checks
  // deck_access for auth.uid(), including revocations, on every renewal.
  const response = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/talesaurus_catalog', {
    method: 'POST', redirect: 'manual',
    headers: { Authorization: auth, apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: grade === 'K' ? '{}' : JSON.stringify({ level: grade }),
  });
  if (!response.ok) return empty(response.status >= 500 ? 503 : 403);
  if (!await assigned(response)) return empty(403);
  const [index, plan] = await Promise.all([
    env.MEDIA.get(`motion/${grade}/v1.json`), env.MEDIA.get(`motion/${grade}/plan-v1.json`),
  ]);
  if (!index) return empty(503);
  const exp = Math.floor(Date.now()/1000) + 3600;
  const mac = await crypto.subtle.sign('HMAC', await signingKey(env), grant(grade, exp));
  const sig = btoa(String.fromCharCode(...new Uint8Array(mac)));
  // Both files are JSON that the publisher checked, so they pass through as text.
  const sheets = await index.text();
  const motion = plan ? await plan.text() : '{}';
  return new Response(`{"exp":${exp},"sig":${JSON.stringify(sig)},"sheets":${sheets},"plan":${motion}}`,
    { headers: { ...cors, 'Content-Type': 'application/json' } });
}

async function read(request, url, env) {
  const match = OBJECT.exec(url.pathname);
  if (!match) return empty(404);
  const exp = url.searchParams.get('exp');
  const sig = url.searchParams.get('sig');
  if (!/^\d{10}$/.test(exp) || Number(exp)*1000 <= Date.now() ||
      !/^[A-Za-z0-9+/]{43}=$/.test(sig)) return empty(403);
  const mac = Uint8Array.from(atob(sig), (c) => c.charCodeAt(0));
  if (!await crypto.subtle.verify('HMAC', await signingKey(env), mac, grant(match[1], exp))) return empty(403);
  const path = url.pathname.slice(1);
  const head = request.method === 'HEAD';
  const range = request.headers.get('range');
  const obj = head ? await env.MEDIA.head(path) :
    await env.MEDIA.get(path, range ? { range: request.headers } : {});
  if (!obj) return empty(404);
  const headers = new Headers(cors);
  headers.set('Content-Type', match[2] === 'mp3' ? 'audio/mpeg' : 'image/webp');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('ETag', obj.httpEtag);
  headers.set('Cache-Control', 'private, max-age=' + Math.max(0, Number(exp)-Math.ceil(Date.now()/1000)));
  let status = 200;
  let size = obj.size;
  if (range && obj.range) {
    const { offset, length } = obj.range;
    headers.set('Content-Range', 'bytes '+offset+'-'+(offset+length-1)+'/'+obj.size);
    status = 206;
    size = length;
  }
  headers.set('Content-Length', String(size));
  return new Response(head ? null : obj.body, { status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && origin !== SITE) return empty(403);
    try {
      if (request.method === 'OPTIONS') return empty(204);
      if (url.pathname === '/session' && request.method === 'POST') return await session(request, url, env);
      if (['GET','HEAD'].includes(request.method)) return await read(request, url, env);
      return empty(405);
    } catch {
      return empty(503);
    }
  },
};
