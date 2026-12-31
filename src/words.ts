/** The word states, and which words to practice today. No browser or network code belongs here. */

export interface Example {
  text: string;
  start: number;
  end: number;
  title: string;
  location: string;
  voice: string;
}

/** A story name, its length in milliseconds, a description, then the sheet, action and pose rectangles. */
export type Motion = [story: string, duration: number, label: string, ...unknown[]];

export interface Card {
  id: string;
  word: string;
  ipa: string;
  meaning: string;
  alt: string;
  src: string;
  voice: string;
  meaningVoice?: string;
  wordBreaks?: string;
  contextPhrase?: string;
  example?: Example;
  /** Arrives with the private deck. The first 200 words have theirs built into the app. */
  motion?: Motion;
}

/** What one word did on one local calendar day. */
export interface Day {
  day: string;
  /** Every answer in listening and matching was right. */
  right: boolean;
  /** The word reached the end of matching, so it has had its turn for the day. */
  finished: boolean;
}

export type History = Readonly<Record<string, readonly Day[]>>;

/**
 * new      not sorted yet, even if an older version of the app practiced it
 * know     he already knew it. Final.
 * todo     chosen to learn, waiting for a turn
 * learning in practice, with one leaf for each good day
 * learned  three good days. Final.
 */
export type WordState =
  | { status: 'new'; leaves: 0 }
  | { status: 'know'; leaves: 0 }
  | { status: 'todo'; leaves: 0 }
  | { status: 'learning'; leaves: 0 | 1 | 2 }
  | { status: 'learned'; leaves: 3 };

export type Status = WordState['status'];
export const STATUSES: readonly Status[] = ['new', 'todo', 'learning', 'learned', 'know'];

const goodDays = (days: readonly Day[]) => days.filter((d) => d.right && d.finished).length;

/** The only place a state is decided. It follows from saved facts, so it cannot drift or skip a step. */
export function wordState(known: boolean | undefined, days: readonly Day[] = []): WordState {
  if (known === undefined) return { status: 'new', leaves: 0 };
  if (known) return { status: 'know', leaves: 0 };
  const leaves = goodDays(days);
  if (leaves >= 3) return { status: 'learned', leaves: 3 };
  if (days.length) return { status: 'learning', leaves: leaves as 0 | 1 | 2 };
  return { status: 'todo', leaves: 0 };
}

export function localDay(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export interface Plan {
  /** Words that already had their turn today. */
  done: Card[];
  /** Words still to practice today. */
  left: Card[];
}

/** Today's words. Words in progress come first, the longest-waiting one at the front, then the backlog. */
export function planToday(
  deck: readonly Card[],
  states: ReadonlyMap<string, WordState>,
  history: History,
  today: string,
  size: number,
): Plan {
  const last = (card: Card) => history[card.id]?.at(-1)?.day ?? '';
  const doneToday = (card: Card) =>
    history[card.id]?.some((d) => d.day === today && d.finished) ?? false;
  const done = deck.filter(doneToday);
  const is = (status: Status) =>
    deck.filter((card) => states.get(card.id)?.status === status && !doneToday(card));
  const learning = is('learning').sort((a, b) => last(a).localeCompare(last(b)));
  return { done, left: [...learning, ...is('todo')].slice(0, Math.max(0, size - done.length)) };
}

/** Groups of two or three keep every round short. */
export function groups<T>(items: readonly T[]): T[][] {
  const count = Math.ceil(items.length / 3);
  const out: T[][] = [];
  let from = 0;
  for (let n = 0; n < count; n++) {
    const size = Math.ceil((items.length - from) / (count - n));
    out.push(items.slice(from, from + size));
    from += size;
  }
  return out;
}

/** A small repeatable shuffle, so a page keeps its order when it draws again. */
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1540483477);
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Words that sound the same or share a meaning would make a second answer right too. */
const alike = (a: Card, b: Card) => a.word === b.word || a.ipa === b.ipa || a.meaning === b.meaning;

/** The right picture and two others, in a mixed order. */
export function choices(target: Card, deck: readonly Card[], seed: string): Card[] {
  const others = deck.filter((card) => !alike(card, target));
  return shuffled([target, ...shuffled(others, seed).slice(0, 2)], seed + target.id);
}

/** Fill a short matching round to three pairs. The fillers are never scored. */
export function pairs(
  round: readonly Card[],
  states: ReadonlyMap<string, WordState>,
  deck: readonly Card[],
) {
  const rank: Record<Status, number> = { know: 0, learned: 1, learning: 2, todo: 3, new: 4 };
  const spare = deck
    .filter((card) => !round.some((other) => alike(card, other)))
    .sort(
      (a, b) => rank[states.get(a.id)?.status ?? 'new'] - rank[states.get(b.id)?.status ?? 'new'],
    );
  return [...round, ...spare.slice(0, Math.max(0, 3 - round.length))];
}

/** Letters to arrange, never already in order when another order exists. */
export function letters(word: string, seed: string): string[] {
  const all = [...word];
  for (let n = 0; n < 8; n++) {
    const mixed = shuffled(all, seed + n);
    if (mixed.join('') !== word) return mixed;
  }
  return all;
}

export const canSpell = (card: Card) => /^[a-z]{2,12}$/.test(card.word);

export interface Headword {
  before: string;
  after: string;
  parts: string[];
}

/** Printed dots and a teaching phrase are display only. Audio, copying and names use the plain word. */
export function headword({ word, wordBreaks, contextPhrase }: Card): Headword {
  const valid =
    !!wordBreaks &&
    wordBreaks.replaceAll('·', '') === word &&
    !/(?<![a-z])·|·(?![a-z])/i.test(wordBreaks);
  const out: Headword = { before: '', after: '', parts: valid ? wordBreaks.split('·') : [word] };
  const phrase = contextPhrase?.split(' ') ?? [];
  const target = word.split(' ');
  const at = phrase.flatMap((_, i) =>
    target.every((part, k) => phrase[i + k] === part) ? [i] : [],
  );
  const [start] = at;
  if (
    at.length === 1 &&
    start !== undefined &&
    phrase.length > target.length &&
    phrase.length <= 8 &&
    (contextPhrase?.length ?? 0) <= 44 &&
    phrase.every((part) => /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(part))
  ) {
    out.before = phrase.slice(0, start).join(' ');
    out.after = phrase.slice(start + target.length).join(' ');
  }
  return out;
}
