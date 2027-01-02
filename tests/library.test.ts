import { afterEach, describe, expect, test, vi } from 'vitest';
import worker from '../media/worker.js';
import { MEDIA } from '../src/config';
import { loadMedia, type Manifest, type Ticket } from '../src/library';

const asset = (letter: string, type: string) => `media/K/${letter.repeat(64)}.${type}`;
const [art, clip, sheet] = [asset('a', 'webp'), asset('b', 'mp3'), asset('c', 'webp')];
const later = art.replace('/K/', '/1/');
const manifest: Manifest = {
  deck: [
    {
      id: 'bat.n.01',
      word: 'bat',
      ipa: 'bæt',
      meaning: 'A flying mammal.',
      alt: 'A bat',
      src: art,
      voice: clip,
      meaningVoice: clip,
    },
  ],
};
const never = () => Promise.reject(Error('Storage must not be asked'));
afterEach(() => void vi.unstubAllGlobals());

describe('private Storage', () => {
  test('each file gets one expiring link, renewed only when it is due', async () => {
    let calls = 0;
    const catalog = await loadMedia(
      manifest,
      async (paths) => {
        calls++;
        expect(paths).toEqual([art, clip]);
        return paths.reverse().map((path) => ({ path, signedUrl: 'signed/' + path, error: null }));
      },
      null,
    );
    expect(catalog.deck[0]).toMatchObject({ src: 'signed/' + art, meaningVoice: 'signed/' + clip });
    await catalog.renew();
    expect(calls).toBe(1);
    expect(catalog.link(`signed/${art}?token=old`)).toBe('signed/' + art);
    expect(catalog.link('elsewhere')).toBe('elsewhere');
    expect(manifest.deck[0]?.src).toBe(art);
    await expect(loadMedia(manifest, async () => [], null)).rejects.toThrow(/Missing/);
  });
});

describe('the media Worker', () => {
  const env = {
    SUPABASE_URL: 'https://test.invalid',
    SUPABASE_PUBLISHABLE_KEY: 'test',
    MEDIA_SECRET: 'fixture',
    MEDIA: {
      async get(path: string, options?: { range?: unknown }) {
        if (path === 'motion/K/v1.json') return new Response(JSON.stringify({ hands: sheet }));
        if (path === 'motion/K/plan-v1.json') return new Response(JSON.stringify(plan));
        if (path === 'motion/1/v1.json') return new Response('{}');
        if (path === 'motion/1/plan-v1.json') return null;
        expect([art, clip, sheet, later]).toContain(path);
        return {
          body: 'ok',
          size: options?.range ? 20 : 2,
          httpEtag: '"tag"',
          range: options?.range ? { offset: 0, length: 2 } : undefined,
        };
      },
    },
  };
  const plan = { 'bat.n.01': ['k9-bat', 1200, 'A bat flies.', 'hands', 'turn', []] };
  const read = (url: string | URL, options: RequestInit = {}): Promise<Response> =>
    worker.fetch(new Request(new URL(url, MEDIA), options), env);
  const session = (headers: Record<string, string> = {}) =>
    read('/session', { method: 'POST', headers });

  test('needs an assigned account, serves only K media and supports audio ranges', async () => {
    vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
      const headers = options.headers as Record<string, string>;
      expect(url).toBe(env.SUPABASE_URL + '/rest/v1/rpc/talesaurus_catalog');
      expect(headers.apikey).toBe('test');
      expect(options.redirect).toBe('manual');
      return Response.json(headers.Authorization === 'Bearer owner' ? manifest : null);
    });
    expect((await session()).status).toBe(401);
    const site = await session({ origin: 'https://vocab.pollos.us' });
    expect(site.status).toBe(401);
    expect(site.headers.get('access-control-allow-origin')).toBe('https://vocab.pollos.us');
    expect((await session({ origin: 'https://lexirex.pollos.us' })).status).toBe(403);
    expect((await session({ Authorization: 'Bearer other' })).status).toBe(403);
    expect((await read('/' + art)).status).toBe(403);

    const ticket = (await (await session({ Authorization: 'Bearer owner' })).json()) as Ticket;
    const { deck, sheets } = await loadMedia(manifest, never, async () => ticket);
    const [card] = deck;
    if (!card || !sheets.hands) throw Error('Missing media');
    expect(card.motion).toEqual(plan['bat.n.01']);
    expect(manifest.deck[0]?.motion).toBeUndefined();
    expect((await read(sheets.hands)).status).toBe(200);
    expect((await read(card.src)).headers.get('content-type')).toBe('image/webp');
    const partial = await read(card.voice, { headers: { range: 'bytes=0-1' } });
    expect(partial.status).toBe(206);
    expect(partial.headers.get('content-range')).toBe('bytes 0-1/20');
    expect(partial.headers.get('content-type')).toBe('audio/mpeg');
    expect((await read(card.src.replace('/K/', '/other/'))).status).toBe(404);
    expect((await read(card.src, { headers: { origin: 'https://other.invalid' } })).status).toBe(
      403,
    );
    for (const exp of [String(ticket.exp + 1), '1000000000']) {
      const changed = new URL(card.src);
      changed.searchParams.set('exp', exp);
      expect((await read(changed)).status).toBe(403);
    }
  });

  test('a link opens the grade it was made for, and no other', async () => {
    const asked: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: string, { body }: RequestInit) => {
      asked.push(JSON.parse(String(body)));
      return Response.json(String(body).includes('"2"') ? null : manifest);
    });
    const open = (grade: string) =>
      read('/session' + grade, { method: 'POST', headers: { Authorization: 'Bearer owner' } });
    const query = async (grade: string) => {
      const { exp, sig } = (await (await open(grade)).json()) as Ticket;
      return '?' + String(new URLSearchParams({ exp: String(exp), sig }));
    };
    const [none, k, first] = [await query(''), await query('?grade=K'), await query('?grade=1')];
    // Kindergarten asks as before, so the Worker and the database can change in either order.
    expect(asked).toEqual([{}, {}, { level: '1' }]);
    for (const links of [none, k]) {
      expect((await read(`/${art}${links}`)).status).toBe(200);
      expect((await read(`/${later}${links}`)).status).toBe(403);
    }
    expect((await read(`/${later}${first}`)).status).toBe(200);
    expect((await read(`/${art}${first}`)).status).toBe(403);
    expect((await open('?grade=2')).status).toBe(403);
    // A grade with words but without published media is not ready.
    expect((await open('?grade=3')).status).toBe(503);
    for (const bad of ['0', '13', 'k', '', '1/../K', 'K\n'])
      expect((await open('?grade=' + encodeURIComponent(bad))).status, bad).toBe(404);
    expect((await read(`/${art.replace('/K/', '/13/')}${k}`)).status).toBe(404);
  });

  test('reads only the start of a long word list', async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(stream) {
          sent++;
          stream.enqueue(new TextEncoder().encode(sent === 1 ? '{"deck"' : ': [{"id": "bat"},'));
        },
      },
      { highWaterMark: 0 },
    );
    vi.stubGlobal('fetch', async () => new Response(body));
    expect((await session({ Authorization: 'Bearer owner' })).status).toBe(200);
    expect(sent).toBeLessThan(5);
    for (const none of ['null', '{"deck": null, "extras": {}}', '{"deck": []}']) {
      vi.stubGlobal('fetch', async () => new Response(none));
      expect((await session({ Authorization: 'Bearer other' })).status).toBe(403);
    }
  });

  test('a denied grant never falls through to Storage', async () => {
    await expect(loadMedia(manifest, never, () => Promise.reject(Error('Denied')))).rejects.toThrow(
      'Denied',
    );
  });

  test('a path outside the media folder is refused', async () => {
    const [card] = manifest.deck;
    if (!card) throw Error('Missing card');
    const ticket = { sig: 'x', exp: 123, sheets: {} };
    const bad = { deck: [{ ...card, src: '../private' }] };
    await expect(loadMedia(bad, never, async () => ticket)).rejects.toThrow('Invalid asset');
  });

  test('a definition without a recording stays text only', async () => {
    const [card] = manifest.deck;
    if (!card) throw Error('Missing card');
    const { meaningVoice, ...textOnly } = card;
    const ticket = { sig: 'sample', exp: 2000000000, sheets: {} };
    const { deck } = await loadMedia({ deck: [textOnly] }, never, async () => ticket);
    expect(deck[0]?.meaning).toBe('A flying mammal.');
    expect(deck[0]?.meaningVoice).toBeUndefined();
    expect(deck[0]?.voice.startsWith(MEDIA + '/media/K/')).toBe(true);
  });
});
