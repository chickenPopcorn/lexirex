/** Sign-in and every request to the server. The offline preview has its own small stand-in. */
import { createClient, type Session } from '@supabase/supabase-js';
import { MEDIA, SITE, key, localLibrary, preview, url } from './config';
import { loadMedia, type Catalog, type Grade, type Manifest, type Ticket } from './library';
import type { Round } from './practice';
import type { Send, SyncReply } from './progress';
import type { Card, Day, Example, History } from './words';

export interface User {
  id: string;
  email: string;
}

const client =
  !preview && url && key
    ? createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'talesaurus.auth.v0' } })
    : null;
export const configured = preview || client !== null;

const previewKey = 'talesaurus.preview.session';
const previewUser = (n: number): User => ({
  id: '00000000-0000-4000-8000-00000000000' + n,
  email: 'Preview ' + n,
});

export function watchUser(show: (user: User | null) => void): () => void {
  if (preview) {
    const read = () => {
      const n = Number(localStorage.getItem(previewKey));
      show(n === 1 || n === 2 ? previewUser(n) : null);
    };
    const listen = (e: StorageEvent) => {
      if (e.key === previewKey) read();
    };
    addEventListener('storage', listen);
    read();
    return () => removeEventListener('storage', listen);
  }
  if (!client) {
    show(null);
    return () => {};
  }
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    // Supabase holds a lock during this callback, so answer after it returns.
    setTimeout(() => {
      const user = session?.user;
      show(user ? { id: user.id, email: user.email ?? 'Google account' } : null);
    }, 0);
  });
  return () => data.subscription.unsubscribe();
}

export async function signIn(): Promise<void> {
  if (preview) {
    localStorage.setItem(previewKey, '1');
    dispatchEvent(new StorageEvent('storage', { key: previewKey }));
    return;
  }
  if (!client) throw Error('Sign-in is not set up.');
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (preview) {
    localStorage.removeItem(previewKey);
    dispatchEvent(new StorageEvent('storage', { key: previewKey }));
    return;
  }
  const { error } = (await client?.auth.signOut({ scope: 'local' })) ?? { error: null };
  if (error) throw error;
}

const soon = () => AbortSignal.timeout(25000);

async function fromPreview<T>(user: User, path: string, body?: unknown): Promise<T> {
  const reply = await fetch('/local/' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'X-Preview-Account': user.id, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : null,
    signal: soon(),
  });
  if (!reply.ok) throw Error('Preview request failed');
  return (await reply.json()) as T;
}

async function rpc<T>(name: string, args: object = {}): Promise<T> {
  if (!client) throw Error('Not connected');
  const { data, error } = await client.rpc(name, args).abortSignal(soon());
  if (error) throw error;
  return data as T;
}

export const sync =
  (user: User): Send =>
  (request) =>
    preview
      ? fromPreview<SyncReply>(user, 'sync', request)
      : rpc<SyncReply>('talesaurus_sync', request);

export const finish =
  (user: User) =>
  async (round: Round): Promise<void> => {
    await (preview ? fromPreview(user, 'finish', round) : rpc('talesaurus_finish', round));
  };

type WireDays = Record<string, [day: string, right: boolean, finished: boolean][]>;
export const practiced = (user: User) => async (): Promise<History> => {
  const days = await (preview
    ? fromPreview<WireDays>(user, 'practice')
    : rpc<WireDays>('talesaurus_practice', { learner: user.id }));
  return Object.fromEntries(
    Object.entries(days).map(([id, rows]) => [
      id,
      rows.map(([day, right, finished]): Day => ({ day, right, finished })),
    ]),
  );
};

async function current(user: User): Promise<Session> {
  const session = (await client?.auth.getSession())?.data.session;
  if (!session || session.user.id !== user.id) throw Error('Account changed');
  return session;
}

/** Null means the media server is down, so the older private storage can answer. Denied stays denied. */
async function ticket(user: User, grade: string): Promise<Ticket | null> {
  const session = await current(user);
  let reply: Response;
  try {
    reply = await fetch(MEDIA + '/session?grade=' + grade, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + session.access_token },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return null;
  }
  if (reply.status >= 500) return null;
  if (!reply.ok) throw Error('Media access denied');
  return (await reply.json()) as Ticket;
}

const still = (deck: Card[], sheets: Record<string, string> = {}): Catalog => ({
  deck,
  sheets,
  renew: () => Promise.resolve(),
  link: (old) => old,
});

/** Every grade this account may read, in school order. One without words cannot be opened yet. */
export const grades = (user: User): Promise<Grade[]> =>
  preview ? fromPreview(user, 'grades') : rpc('talesaurus_grades');

export async function library(user: User, grade: string): Promise<Catalog> {
  if (preview) {
    const saved = await fromPreview<{ deck: Card[]; sheets: Record<string, string> }>(
      user,
      'catalog?grade=' + grade,
    );
    return still(saved.deck, saved.sheets);
  }
  if (!client) throw Error('Not connected');
  if (localLibrary && grade === 'K') {
    const reply = await fetch('/local/catalog', {
      headers: { Authorization: 'Bearer ' + (await current(user)).access_token },
      cache: 'no-store',
      mode: 'same-origin',
      redirect: 'error',
      signal: soon(),
    });
    if (reply.ok) {
      const saved = (await reply.json()) as { deck: Card[]; sheets: Record<string, string> };
      return still(saved.deck, saved.sheets);
    }
    if (reply.status !== 403) throw Error('Local library unavailable');
  }
  const bucket = client.storage.from('talesaurus');
  const manifest = await rpc<Manifest | null>('talesaurus_catalog', { level: grade });
  if (!manifest?.deck.length) return still([]);
  const catalog = await loadMedia(
    manifest,
    async (paths) => {
      const { data, error } = await bucket.createSignedUrls(paths, 3600);
      if (error) throw error;
      return data;
    },
    location.origin === SITE ? () => ticket(user, grade) : null,
  );
  // Book sentences live at the reader's own path. Without them each card reads its definition.
  const { data } = await bucket.download(`examples/${user.id}.json`, {}, { cache: 'no-store' });
  if (data) addExamples(catalog.deck, await data.text());
  return catalog;
}

export function addExamples(deck: Card[], json: string) {
  let samples: Record<string, Partial<Example>>;
  try {
    samples = JSON.parse(json) as Record<string, Partial<Example>>;
  } catch {
    return;
  }
  for (const card of deck) {
    const { text, title, location: place, voice, start, end } = samples[card.id] ?? {};
    if (!text || !title || !place || !voice?.startsWith('data:audio/mpeg;base64,')) continue;
    if (start === undefined || end === undefined || start < 0 || end > text.length) continue;
    // Highlight only the exact word that was checked against the edition.
    if (text.slice(start, end).toLowerCase() !== card.word) continue;
    card.example = { text, title, location: place, voice, start, end };
  }
}
