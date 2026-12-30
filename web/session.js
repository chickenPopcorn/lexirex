import { loadMedia, completedRounds, mediaOrigin } from './library.js';
import config from './config.js';

const local = config.preview && location.hostname === '127.0.0.1';
const previewKey = 'talesaurus.preview.session';
const client =
  !config.preview && config.url && config.key
    ? globalThis.supabase.createClient(config.url, config.key, {
        auth: { flowType: 'pkce', storageKey: 'talesaurus.auth.v0' },
      })
    : null;
export const configured = Boolean(client);
export const preview = local;
export function previewAccount(index) {
  if (!local || ![1, 2].includes(index)) throw Error('Local preview unavailable');
  return { id: '00000000-0000-4000-8000-00000000000' + index, email: 'Preview ' + index };
}
export function watchAccount(fn) {
  if (client) {
    client.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => fn(session?.user || null), 0);
    });
  } else if (local) {
    const reload = () => {
      const n = Number(localStorage.getItem(previewKey));
      fn(n === 1 || n === 2 ? previewAccount(n) : null);
    };
    addEventListener('storage', (e) => {
      if (e.key === previewKey) reload();
    });
    reload();
  } else fn(null);
}
export async function signInGoogle() {
  if (!client) throw Error('Google sign-in needs Talesaurus configuration.');
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}
export function signInPreview(index) {
  const account = previewAccount(index);
  localStorage.setItem(previewKey, String(index));
  return account;
}
export async function signOut() {
  if (local) localStorage.removeItem(previewKey);
  if (client) {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }
}

async function request(user, path, body) {
  const result = await fetch(path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'X-Preview-Account': user.id, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  if (!result.ok) throw Error('Preview request failed');
  return result.json();
}
export function transport(user) {
  if (local) return (data) => request(user, './sync', data);
  return async (data) => {
    const { data: result, error } = await client
      .rpc('talesaurus_sync', data)
      .abortSignal(AbortSignal.timeout(25000));
    if (error) throw error;
    return result;
  };
}
async function mediaTicket(user) {
  const { data: { session } } = await client.auth.getSession();
  if (!session || session.user.id !== user.id) throw Error('Account changed.');
  let response;
  try {
    response = await fetch(mediaOrigin + '/session', {
      method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token },
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
  } catch {
    return null;
  }
  if (response.status >= 500) return null;
  if (!response.ok) throw Error('Media access denied');
  return response.json();
}

export async function library(user) {
  if (local) return request(user, './catalog');
  if (config.localCatalog && location.hostname === '127.0.0.1') {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (session?.user.id !== user.id) throw Error('Account changed.');
    const response = await fetch('./catalog', {
      headers: { Authorization: 'Bearer ' + session.access_token },
      cache: 'no-store',
      mode: 'same-origin',
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
    });
    if (response.ok) return response.json();
    if (response.status !== 403) throw Error('Local library unavailable.');
  }
  const bucket = client.storage.from('talesaurus');
  // A private v0 deck replaces the release for its owner. Storage enforces ownership.
  const read = async (path) => {
    const { data, error } = await bucket.download(path, {}, { cache: 'no-store' });
    if (!error) return JSON.parse(await data.text());
    if (['403', '404'].includes(String(error.statusCode)) || error.code === 'NoSuchKey') return null;
    throw error;
  };
  const { data: manifest, error } = await client.rpc('talesaurus_catalog')
    .abortSignal(AbortSignal.timeout(25000));
  if (error) throw error;
  // Legacy packs remain available for rollback and accounts without a relational deck.
  const catalog = manifest
    ? await loadMedia(manifest, bucket,
        location.origin === 'https://vocab.pollos.us' ? () => mediaTicket(user) : null)
    : (await read('decks/' + user.id + '.json')) ?? (await read('catalog.json'));
  if (manifest) {
    catalog.rounds = completedRounds(user.id, async (round) => {
      const result = await client.rpc('talesaurus_finish', round).abortSignal(AbortSignal.timeout(25000));
      if (result.error) throw result.error;
    });
  }
  if (!catalog?.deck?.length) return { deck: [] };
  // Only explicitly permitted media packs live at the authenticated user's path.
  // A missing or inaccessible pack leaves every definition playable.
  try {
    const samples = await read('examples/' + user.id + '.json');
    if (samples) {
      for (const card of catalog.deck) {
        const x = samples[card.id];
        if (
          x?.text &&
          x.title &&
          x.location &&
          x.voice?.startsWith('data:audio/mpeg;base64,') &&
          Number.isInteger(x.start) &&
          Number.isInteger(x.end) &&
          x.start >= 0 &&
          x.end <= x.text.length &&
          x.text.slice(x.start, x.end).toLowerCase() === card.word
        )
          card.example = x;
      }
    }
  } catch {
    /* Definition fallback. */
  }
  return catalog;
}
