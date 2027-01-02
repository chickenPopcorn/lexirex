/** Answers for Supabase and the media Worker, with an invented deck. No request leaves the browser. */
import type { BrowserContext, Page, Route } from '@playwright/test';
import { empty, finish, practice, sync, type Account } from '../build/backend';
import type { Round } from '../src/practice';
import type { SyncRequest } from '../src/progress';
import type { Card } from '../src/words';

export const SUPABASE = 'https://sample.supabase.co';
const MEDIA = 'https://talesaurus-media.rxie25.workers.dev';
const USER = '11111111-1111-4111-8111-111111111111';

const COLORS: Record<string, string> = {
  sunflower: '#e2b93b',
  cat: '#8a7a66',
  moon: '#d9d2b0',
  apple: '#b5483a',
  boat: '#4a7a94',
  tree: '#5b7d4a',
  drum: '#a2543c',
  fish: '#5f8fa8',
  kite: '#c46f8b',
  leaf: '#7a9a55',
};
export const WORDS = Object.keys(COLORS);
/** Grade 1 in the pretend project. Its pictures come after the Kindergarten ones. */
export const LATER = ['ballet', 'inch', 'dwarf'];
const hash = (n: number) => n.toString(16).padStart(64, '0');
const id = (word: string) => word + '.n.01';
const cards = (grade: string, words: string[], from: number): Card[] =>
  words.map((word, i) => ({
    id: id(word),
    word,
    ipa: word,
    meaning: `This is a made-up line about the word ${word}.`,
    alt: `A painted ${word}`,
    src: `media/${grade}/${hash(from + i)}.webp`,
    voice: `media/${grade}/${hash(from + i)}.mp3`,
    meaningVoice: `media/${grade}/${hash(from + i + 100)}.mp3`,
    ...(word === 'sunflower' ? { wordBreaks: 'sun·flow·er' } : {}),
  }));
const deck = cards('K', WORDS, 0);

/** One word whose animation arrives with the private deck, not with the app. */
const SHEET = `media/K/${hash(200)}.webp`;
const CELL = [0, 0, 105, 105];
const PLAN = {
  [id('cat')]: ['k9-cat', 900, 'A cat turns.', 'k9-sheet-001', 'turn', [CELL, CELL, CELL, CELL]],
};

const picture = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420"><rect width="420" height="420" fill="#fff"/><circle cx="210" cy="210" r="140" fill="${COLORS[WORDS[n] ?? ''] ?? '#999'}"/></svg>`;

/** A quarter second of silence. */
function silence(): Buffer {
  const samples = 2000;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

const user = {
  id: USER,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'reader@example.com',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const session = {
  access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: USER, exp: 4102444800 })}.test`,
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 3600 * 24,
  expires_at: 4102444800,
  user,
};

export class FakeServer {
  account: Account = empty();
  down = false;
  /** Media links made before the last change of this value are refused. */
  grant = 'first';
  /** Hold the word list back until this settles. */
  wait: Promise<void> | undefined;
  /** Every request path, for checking what was and was not asked. */
  asked: string[] = [];
  /** Grade 2 is open to this account but has no words yet. */
  readonly decks = new Map<string, Card[]>();
  constructor(readonly deck: Card[]) {
    if (!deck.length) return;
    this.decks
      .set('K', deck)
      .set('1', cards('1', LATER, 50))
      .set('2', []);
  }

  known(word: string): unknown {
    return this.account.fields['known:' + id(word)]?.value;
  }
  sort(known: Record<string, boolean>) {
    this.account.fields.grade = { value: 'K', id: 'seed' };
    for (const [word, value] of Object.entries(known))
      this.account.fields['known:' + id(word)] = { value, id: 'seed' };
  }
  practiced(word: string, days: string[]) {
    for (const day of days)
      for (const game of ['listen', 'match'] as const) {
        const round = { learner: USER, session_id: crypto.randomUUID(), game, day };
        finish(this.account, { ...round, results: [{ sense: id(word), correct: true }] }, day);
      }
  }
  results(game: string) {
    return Object.values(this.account.rounds)
      .filter((round) => round.game === game)
      .flatMap((round) =>
        round.results.map((r) => `${r.sense?.split('.')[0]} ${r.correct ? 'yes' : 'no'}`),
      );
  }

  handle = async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body, headers });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    this.asked.push(url.pathname);
    if (this.down) return route.abort('internetdisconnected');
    if (url.pathname === '/auth/v1/authorize')
      return route.fulfill({
        status: 302,
        headers: { Location: url.searchParams.get('redirect_to') + '?code=sample' },
      });
    if (url.pathname === '/auth/v1/token') return json(session);
    if (url.pathname === '/auth/v1/user') return json(user);
    if (url.pathname.startsWith('/auth/')) return json({});
    const body = () => request.postDataJSON() as unknown;
    if (url.pathname.endsWith('/talesaurus_sync'))
      return json(sync(this.account, body() as SyncRequest));
    if (url.pathname.endsWith('/talesaurus_practice')) return json(practice(this.account));
    if (url.pathname.endsWith('/talesaurus_grades'))
      return json(
        [...this.decks].map(([id, { length: words }]) => ({
          id,
          label: id === 'K' ? 'Kindergarten' : 'Grade ' + id,
          words,
        })),
      );
    if (url.pathname.endsWith('/talesaurus_catalog')) {
      const { level } = body() as { level: string };
      await this.wait;
      const found = this.decks.get(level);
      return json(found ? { deck: found, extras: {} } : null);
    }
    if (url.pathname.endsWith('/talesaurus_finish')) {
      finish(this.account, body() as Round, new Date().toISOString().slice(0, 10));
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === '/storage/v1/object/sign/talesaurus') {
      const { paths } = body() as { paths: string[] };
      return json(
        paths.map((path) => ({
          path,
          error: null,
          signedURL: `/object/sign/talesaurus/${path}?token=${this.grant}`,
        })),
      );
    }
    if (url.pathname === '/session')
      return json({
        sig: this.grant,
        exp: 4102444800,
        sheets: { 'k9-sheet-001': SHEET },
        plan: PLAN,
      });
    const [, number, type] = /([a-f0-9]{64})\.(webp|mp3)$/.exec(url.pathname) ?? [];
    const held = url.searchParams.get('sig') ?? url.searchParams.get('token');
    if (type && held !== this.grant) return json({ message: 'Link expired' }, 403);
    if (type === 'webp')
      return route.fulfill({
        contentType: 'image/svg+xml',
        headers,
        body: picture(parseInt(number ?? '', 16)),
      });
    if (type === 'mp3')
      return route.fulfill({ contentType: 'audio/wav', headers, body: silence() });
    return json({ message: 'Not found' }, 404);
  };
}

export async function fakeServer(context: BrowserContext, cards = deck): Promise<FakeServer> {
  const server = new FakeServer(cards);
  await context.route(SUPABASE + '/**', server.handle);
  await context.route(MEDIA + '/**', server.handle);
  return server;
}

/** Start with a saved session, as on any visit after the first. */
export async function signedIn(page: Page) {
  await page.addInitScript((saved) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem('talesaurus.auth.v0', saved);
    sessionStorage.setItem('seeded', '1');
  }, JSON.stringify(session));
}
