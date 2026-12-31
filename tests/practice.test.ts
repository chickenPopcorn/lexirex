import type { PGlite } from '@electric-sql/pglite';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  empty,
  finish as fakeFinish,
  practice as fakePractice,
  sync as fakeSync,
} from '../build/backend';
import { Practice, addRounds, type Game, type Result, type Round } from '../src/practice';
import type { Day, History } from '../src/words';
import { finish, live, owner, practice, x, y } from './sql/database';
import { MemoryStorage } from './storage';

const hit = (sense: string): Result => ({ sense, correct: true });
const miss = (sense: string): Result => ({ sense, correct: false });
const asHistory = (days: Record<string, [string, boolean, boolean][]>): History =>
  Object.fromEntries(
    Object.entries(days).map(([id, rows]) => [
      id,
      rows.map(([day, right, finished]): Day => ({ day, right, finished })),
    ]),
  );
const dayBefore = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const [today, yesterday] = [dayBefore(0), dayBefore(1)];

const sample: { game: Game; results: Result[]; day: string }[] = [
  { game: 'listen', day: yesterday, results: [miss(x), hit(x), hit(y)] },
  { game: 'match', day: yesterday, results: [hit(x), hit(y)] },
  { game: 'spell', day: yesterday, results: [miss(y), hit(y)] },
  { game: 'listen', day: today, results: [hit(y), hit(x)] },
  { game: 'match', day: today, results: [hit(x)] },
];

describe('one set of rules for a day of practice', () => {
  test('the database, the offline preview and this device all agree', async () => {
    const db = await live(onTestFinished);
    await db.query('delete from talesaurus.practice_sessions');
    const account = empty();
    for (const { game, results, day } of sample) {
      await finish(db, results, { game, day });
      fakeFinish(
        account,
        { learner: owner, session_id: crypto.randomUUID(), game, results, day },
        today,
      );
    }
    const saved = await practice(db);
    expect(saved).toEqual({
      [x]: [
        [yesterday, false, true],
        [today, true, true],
      ],
      [y]: [
        [yesterday, true, true],
        [today, true, false],
      ],
    });
    expect(fakePractice(account)).toEqual(saved);
    expect(addRounds({}, sample)).toEqual(asHistory(saved ?? {}));
  });

  test('rounds the server has already counted change nothing when added again', () => {
    const once = addRounds({}, sample);
    expect(addRounds(once, sample)).toEqual(once);
  });

  test('the preview keeps the same sync rules for a stale edit', () => {
    const account = empty();
    const send = (value: boolean, base: string | null, operation: string) =>
      fakeSync(account, {
        learner: owner,
        operation,
        changes: { ['known:' + x]: { value, base } },
      });
    expect(send(true, null, 'a').conflicts).toEqual({});
    expect(send(false, null, 'b').conflicts).toEqual({ ['known:' + x]: false });
    expect(send(false, 'a', 'c').fields['known:' + x]).toEqual({ value: false, id: 'c' });
  });
});

/** The real functions, reached the way the browser reaches them. */
const connect = (db: PGlite) => ({
  send: async ({ session_id, game, results, day, learner }: Round) => {
    await finish(db, results, { game, day, learner, round: session_id });
  },
  load: async () => asHistory((await practice(db)) ?? {}),
});

describe('saving a round', () => {
  test('a round finished offline shows at once and survives a reload', async () => {
    const storage = new MemoryStorage();
    const down = () => Promise.reject(Error('offline'));
    const first = new Practice('a', down, down, storage);
    first.finish('match', [hit(x)], today);
    await first.refresh();
    expect(first.error).toBe(true);
    expect(first.pending).toBe(true);
    expect(first.history[x]).toEqual([{ day: today, right: true, finished: true }]);
    first.close();

    const other = new Practice('b', down, down, storage);
    expect(other.history).toEqual({});
    other.close();

    const sent: Round[] = [];
    const again = new Practice(
      'a',
      async (r) => void sent.push(r),
      async () => ({}),
      storage,
    );
    await again.refresh();
    expect(again.pending).toBe(false);
    expect(sent).toMatchObject([{ learner: 'a', game: 'match', day: today, results: [hit(x)] }]);
    again.close();
  });

  test('a lost reply sends the same round again and the database counts it once', async () => {
    const db = await live(onTestFinished);
    const { send, load } = connect(db);
    const storage = new MemoryStorage();
    let drop = true;
    const client = new Practice(
      owner,
      async (round) => {
        await send(round);
        if (drop) throw Error('connection lost');
      },
      load,
      storage,
    );
    client.finish('match', [hit(y)], today);
    await client.refresh();
    expect(client.pending).toBe(true);
    drop = false;
    await client.refresh();
    expect(client.pending).toBe(false);
    expect(client.history[y]).toEqual([{ day: today, right: true, finished: true }]);
    const { rows } = await db.query(
      'select 1 from talesaurus.practice_attempts where sense_id=$1',
      [y],
    );
    expect(rows).toHaveLength(1);
    client.close();
  });

  test('a round with an impossible day or bad content cannot block the ones behind it', async () => {
    const db = await live(onTestFinished);
    const { send, load } = connect(db);
    const storage = new MemoryStorage();
    const client = new Practice(owner, send, load, storage);
    client.finish('match', [hit(x)], '2001-01-01');
    client.finish('match', [miss(x)], today);
    storage.setItem(`talesaurus.round.${owner}.damaged`, '{');
    client.finish('match', [hit(y)], today);
    await client.refresh();
    await client.refresh();
    expect(client.error).toBe(false);
    expect(client.pending).toBe(false);
    // The first round keeps its result under the server's own date.
    expect(client.history[x]?.at(-1)).toMatchObject({ right: true, finished: true });
    expect(client.history[y]).toEqual([{ day: today, right: true, finished: true }]);
    client.close();
  });
});
