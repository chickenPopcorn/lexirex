/** Only card text and expiring links are held in memory. The browser asks for media when it is used. */
import { MEDIA } from './config';
import type { Card, Motion } from './words';

/** One school grade this account may read. */
export interface Grade {
  /** K, or 1 to 12. */
  id: string;
  label: string;
  words: number;
}
export interface Manifest {
  deck: Card[];
  extras?: Record<string, string>;
}
export interface Ticket {
  sig: string;
  exp: number;
  sheets: Record<string, string>;
  /** Animations by sense, for the words that are not built into the app. */
  plan?: Record<string, Motion>;
}
export interface Catalog {
  deck: Card[];
  /** Pose sheets for the animated paintings, by name. */
  sheets: Record<string, string>;
  /** Replace links that are about to expire. */
  renew: () => Promise<void>;
  /** The current link for the file behind an older one. */
  link: (old: string) => string;
}
interface Signed {
  path: string | null;
  signedUrl: string | null;
  error: string | null;
}

const ASSET = /^media\/(K|[1-9]|1[0-2])\/[a-f0-9]{64}\.(webp|mp3)$/;
const MEDIA_KEYS = ['src', 'voice', 'meaningVoice'] as const;
/** A new link changes only the part after the question mark. */
const file = (link: string) => link.split('?')[0] ?? '';

export async function loadMedia(
  manifest: Manifest,
  signUrls: (paths: string[]) => Promise<Signed[]>,
  authorize: (() => Promise<Ticket | null>) | null,
): Promise<Catalog> {
  const deck = manifest.deck.map((card) => ({ ...card }));
  const sheets: Record<string, string> = {};
  const refs = deck.flatMap((card) =>
    MEDIA_KEYS.flatMap((field) => {
      const path = card[field];
      return path ? [{ card, field, path }] : [];
    }),
  );
  let expires = 0;
  let pending: Promise<void> | null = null;
  let links = new Map<string, string>();
  const remember = () => {
    const all = [...refs.map(({ card, field }) => card[field] ?? ''), ...Object.values(sheets)];
    links = new Map(all.map((link) => [file(link), link]));
  };

  async function sign() {
    const ticket = await authorize?.();
    if (ticket) {
      const { sig, exp } = ticket;
      if (!sig || !Number.isSafeInteger(exp) || !ticket.sheets) throw Error('Invalid media grant');
      const query = new URLSearchParams({ exp: String(exp), sig });
      const link = (path: string) => {
        if (!ASSET.test(path)) throw Error('Invalid asset key');
        return `${MEDIA}/${path}?${query}`;
      };
      const media = refs.map(({ path }) => link(path));
      const motion = Object.entries(ticket.sheets).map(([name, path]) => [name, link(path)]);
      refs.forEach(({ card, field }, i) => (card[field] = media[i] ?? ''));
      Object.assign(sheets, Object.fromEntries(motion));
      remember();
      for (const card of deck) {
        const plan = ticket.plan?.[card.id];
        if (plan) card.motion = plan;
      }
      expires = Date.now() + 45 * 60 * 1000;
      return;
    }
    // An unavailable media server can use the private storage rules, for still pictures only.
    const paths = [...new Set(refs.map(({ path }) => path))];
    const batches: string[][] = [];
    for (let i = 0; i < paths.length; i += 100) batches.push(paths.slice(i, i + 100));
    const signed = new Map<string, string>();
    for (const entry of (await Promise.all(batches.map(signUrls))).flat()) {
      if (entry.error || !entry.signedUrl || !entry.path) throw Error('Private media unavailable');
      signed.set(entry.path, entry.signedUrl);
    }
    if (paths.some((path) => !signed.has(path))) throw Error('Missing private media');
    for (const { card, field, path } of refs) card[field] = signed.get(path) ?? '';
    remember();
    expires = Date.now() + (authorize ? 60 : 2700) * 1000;
  }

  const catalog: Catalog = {
    deck,
    sheets,
    renew: () => {
      if (Date.now() < expires) return Promise.resolve();
      pending ??= sign().finally(() => (pending = null));
      return pending;
    },
    link: (old) => links.get(file(old)) ?? old,
  };
  await catalog.renew();
  return catalog;
}
