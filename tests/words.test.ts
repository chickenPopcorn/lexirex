import { describe, expect, test } from 'vitest';
import {
  choices,
  groups,
  headword,
  letters,
  localDay,
  pairs,
  planToday,
  shuffled,
  wordState,
  type Card,
  type Day,
  type History,
  type WordState,
} from '../src/words';

const card = (word: string, more: Partial<Card> = {}): Card => ({
  id: word + '.n.01',
  word,
  ipa: word,
  meaning: 'A ' + word + '.',
  alt: 'A painted ' + word,
  src: word + '.webp',
  voice: word + '.mp3',
  ...more,
});
const deck = ['ant', 'bee', 'cat', 'dog', 'eel', 'fox', 'gnu', 'hen'].map((word) => card(word));
const good = (day: string): Day => ({ day, right: true, finished: true });
const slip = (day: string): Day => ({ day, right: false, finished: true });

describe('word states', () => {
  test('a card starts new and the swipe decides its pile', () => {
    expect(wordState(undefined)).toEqual({ status: 'new', leaves: 0 });
    expect(wordState(true)).toEqual({ status: 'know', leaves: 0 });
    expect(wordState(false)).toEqual({ status: 'todo', leaves: 0 });
  });

  test('three good days on three dates turn a word from learning to learned', () => {
    const days = [good('2026-01-01')];
    expect(wordState(false, days)).toEqual({ status: 'learning', leaves: 1 });
    days.push(good('2026-01-03'));
    expect(wordState(false, days)).toEqual({ status: 'learning', leaves: 2 });
    days.push(good('2026-02-01'));
    expect(wordState(false, days)).toEqual({ status: 'learned', leaves: 3 });
  });

  test('a slip earns no leaf and never takes one away', () => {
    const days = [good('2026-01-01'), slip('2026-01-02')];
    expect(wordState(false, days)).toEqual({ status: 'learning', leaves: 1 });
    expect(wordState(false, [...days, good('2026-01-03')])).toMatchObject({ leaves: 2 });
  });

  test('a day he left half way is not a good day', () => {
    expect(wordState(false, [{ day: '2026-01-01', right: true, finished: false }])).toEqual({
      status: 'learning',
      leaves: 0,
    });
  });

  test('know and learned are final until a grown-up moves the word', () => {
    const three = ['2026-01-01', '2026-01-02', '2026-01-03'].map(good);
    expect(wordState(true, three).status).toBe('know');
    expect(wordState(false, [...three, slip('2026-01-04')]).status).toBe('learned');
    expect(wordState(false, []).status).toBe('todo');
  });

  test('old practice alone does not sort a card', () => {
    expect(wordState(undefined, [good('2026-01-01')]).status).toBe('new');
  });
});

describe('today', () => {
  const today = '2026-01-05';
  const plan = (known: Record<string, boolean>, history: History, size = 3) => {
    const id = (word: string) => word + '.n.01';
    const byId = Object.fromEntries(Object.entries(history).map(([w, d]) => [id(w), d]));
    const states = new Map<string, WordState>(
      deck.map((c) => [c.id, wordState(known[c.word], byId[c.id])]),
    );
    const result = planToday(deck, states, byId, today, size);
    return { done: result.done.map((c) => c.word), left: result.left.map((c) => c.word) };
  };

  test('words in progress come before the backlog, the longest wait first', () => {
    const known = { ant: false, bee: false, cat: false, dog: false, eel: true };
    const history = { cat: [good('2026-01-03')], dog: [good('2026-01-01')] };
    expect(plan(known, history)).toEqual({ done: [], left: ['dog', 'cat', 'ant'] });
  });

  test('words already done count toward the size, and do not come back the same day', () => {
    const known = { ant: false, bee: false, cat: false, dog: false };
    expect(plan(known, { ant: [good(today)], bee: [slip(today)] })).toEqual({
      done: ['ant', 'bee'],
      left: ['cat'],
    });
    expect(
      plan(known, { ant: [good(today)], bee: [good(today)], cat: [good(today)] }).left,
    ).toEqual([]);
  });

  test('a word he left half way returns the same day', () => {
    const left = [{ day: today, right: true, finished: false }];
    expect(plan({ ant: false }, { ant: left })).toEqual({ done: [], left: ['ant'] });
  });

  test('new, known and learned words are never practiced', () => {
    const three = ['2026-01-01', '2026-01-02', '2026-01-03'].map(good);
    expect(plan({ ant: true, bee: false }, { bee: three }).left).toEqual([]);
  });

  test('the day follows the clock on the wall', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('rounds', () => {
  test('groups hold two or three words whenever that is possible', () => {
    const sizes = (n: number) =>
      groups(Array.from({ length: n }, (_, i) => i)).map((g) => g.length);
    expect(sizes(0)).toEqual([]);
    expect(sizes(1)).toEqual([1]);
    for (let n = 2; n <= 15; n++) {
      expect(sizes(n).reduce((a, b) => a + b, 0)).toBe(n);
      expect(sizes(n).every((size) => size === 2 || size === 3)).toBe(true);
    }
  });

  test('a shuffle is repeatable and keeps every item', () => {
    expect(shuffled(deck, 'a')).toEqual(shuffled(deck, 'a'));
    expect(new Set(shuffled(deck, 'a'))).toEqual(new Set(deck));
  });

  test('listening offers three different words, one of them right', () => {
    const twin = card('ant', { id: 'ant.n.02' });
    for (const target of deck) {
      const options = choices(target, [...deck, twin], 'seed');
      expect(options).toHaveLength(3);
      expect(options).toContain(target);
      expect(new Set(options.map((c) => c.word)).size).toBe(3);
    }
  });

  test('words that sound alike or share a meaning are never offered together', () => {
    const [ant, ...rest] = deck;
    if (!ant) throw Error('Missing card');
    const aunt = card('aunt', { ipa: ant.ipa });
    const emmet = card('emmet', { meaning: ant.meaning });
    for (let n = 0; n < 20; n++) {
      const options = choices(ant, [ant, aunt, emmet, ...rest], 'seed' + n).map((c) => c.word);
      expect(options).toHaveLength(3);
      expect(options).not.toContain('aunt');
      expect(options).not.toContain('emmet');
    }
    const words = pairs([ant], new Map(), [ant, aunt, emmet, ...rest]).map((c) => c.word);
    expect(words).toEqual(['ant', ...rest.slice(0, 2).map((c) => c.word)]);
  });

  test('a short matching round is filled with words he knows', () => {
    const states = new Map(deck.map((c) => [c.id, wordState(c.word === 'hen' ? true : undefined)]));
    const cards = pairs(deck.slice(0, 2), states, deck);
    expect(cards.map((c) => c.word)).toEqual(['ant', 'bee', 'hen']);
    expect(pairs(deck.slice(0, 3), states, deck)).toHaveLength(3);
  });

  test('letters are mixed but never lost, repeated letters included', () => {
    for (const word of ['cat', 'umbrella', 'to', 'grasshopper']) {
      const mixed = letters(word, 'seed');
      expect(mixed.join('')).not.toBe(word);
      expect([...mixed].sort()).toEqual([...word].sort());
    }
    expect(letters('oo', 'seed')).toEqual(['o', 'o']);
  });
});

describe('printed headword', () => {
  test('shows dictionary dots only when they spell the word', () => {
    expect(headword(card('robin', { wordBreaks: 'rob·in' })).parts).toEqual(['rob', 'in']);
    for (const wordBreaks of ['ro·ban', '·robin', 'robin·', 'rob··in'])
      expect(headword(card('robin', { wordBreaks })).parts).toEqual(['robin']);
  });

  test('puts a teaching phrase around the word', () => {
    expect(headword(card('potatoes', { contextPhrase: 'mashed potatoes' }))).toEqual({
      before: 'mashed',
      after: '',
      parts: ['potatoes'],
    });
    expect(headword(card('path', { contextPhrase: 'a path is a path' })).before).toBe('');
    expect(headword(card('path', { contextPhrase: 'path' })).before).toBe('');
  });
});
