import type { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';
import { Progress, type Fields, type Send, type SyncReply } from '../src/progress';
import { openPreview, previewIds, transact } from './sql/database';
import { MemoryStorage } from './storage';

let db: PGlite;
const [first, second] = previewIds;
function device(
  id: string = first,
  storage = new MemoryStorage(),
  request: Send = (p) => transact(db, id, p),
) {
  return new Progress(id, request, storage);
}
const saved = (value: unknown) => ({ value, id: crypto.randomUUID() });
beforeAll(async () => {
  db = await openPreview();
});
afterAll(async () => {
  await db.close();
});
test('Postgres access requires sign-in and matching account, table is not directly readable', async () => {
  await assert.rejects(() => transact(db, first, { learner: second }), /Wrong account/);
  for (const role of ['authenticated', 'anon']) {
    await assert.rejects(
      () =>
        db.transaction(async (t) => {
          await t.exec('set local role ' + role);
          await t.query('select * from public.lexirex_progress');
        }),
      /permission denied/,
    );
  }
  await assert.rejects(
    () =>
      db.transaction(async (t) => {
        await t.exec('set local role anon');
        await t.query('select public.lexirex_sync($1)', [first]);
      }),
    /permission denied/,
  );
  await assert.rejects(
    () =>
      transact(db, first, {
        learner: first,
        operation: crypto.randomUUID(),
        changes: { grade: { value: '7', base: null } },
      }),
    /Invalid learner field/,
  );
});
test('separate device edits merge, while sign-in stays isolated', async () => {
  const a = device(),
    b = device(),
    other = device(second);
  await Promise.all([a.refresh(), b.refresh()]);
  a.write({ grade: 'K', 'known:old': true });
  b.write({ 'known:two': true });
  await Promise.all([a.refresh(), b.refresh()]);
  await Promise.all([a.refresh(), b.refresh(), other.refresh()]);
  assert.deepEqual(a.values, b.values);
  assert.deepEqual(a.values, { grade: 'K', 'known:old': true, 'known:two': true });
  assert.deepEqual(other.values, {});
});
test('lost response, reload and retry do not undo a newer save', async () => {
  const storage = new MemoryStorage();
  const offline = device(first, storage, async (p) => {
    await transact(db, first, p);
    throw Error('Disconnected');
  });
  offline.write({ 'known:one': true });
  await offline.refresh();
  assert.equal(offline.queue.length, 1);
  offline.close();
  const latest = device();
  await latest.refresh();
  latest.write({ 'known:one': false });
  await latest.refresh();
  assert.equal(device(second, storage).queue.length, 0);
  const restored = device(first, storage);
  await restored.refresh();
  assert.equal(restored.values['known:one'], false);
  assert.equal(restored.queue.length, 0);
  assert.deepEqual(restored.conflicts, {});
});
test('stale cursor is dropped, collisions go to parent, independent edits survive', async () => {
  const a = device(),
    b = device();
  await Promise.all([a.refresh(), b.refresh()]);
  a.write({ cursor: 'one', 'known:two': false });
  await a.refresh();
  a.write({ 'known:two': true });
  await a.refresh();
  b.write({ cursor: 'two', 'known:two': false, 'known:three': true });
  await b.refresh();
  assert.equal(b.values.cursor, 'one');
  assert.equal(b.values['known:three'], true);
  assert.equal(b.values['known:two'], true);
  assert.deepEqual(b.conflicts, { 'known:two': false });
  b.resolve('known:two', false);
  await b.refresh();
  await a.refresh();
  assert.equal(a.values['known:two'], false);
  assert.deepEqual(b.conflicts, {});
});
test('choices from the old word picker cannot hide words', async () => {
  const storage = new MemoryStorage();
  const edit = 'talesaurus.v0.returning.edit.old';
  storage.setItem(
    edit,
    JSON.stringify({ operation: 'old', changes: { 'member:b': { value: false } } }),
  );
  const fields = {
    'member:a': saved(true),
    'known:a': saved(true),
    grade: saved('K'),
    cursor: saved('c'),
  };
  const client = device('returning', storage, async (request) => {
    assert.equal(request.operation, undefined);
    return { fields, conflicts: {} };
  });
  await client.refresh();
  assert.deepEqual(client.values, { grade: 'K', 'known:a': true, cursor: 'c' });
  assert.equal(storage.getItem(edit), null);
});

test('the daily practice size accepts only the three offered sizes', async () => {
  const sent: unknown[] = [];
  const client = device(first, new MemoryStorage(), async ({ changes }) => {
    if (changes) sent.push(Object.values(changes)[0]?.value);
    const fields: Fields = sent.length ? { practice: saved(sent.at(-1)) } : {};
    return { fields, conflicts: {} };
  });
  assert.equal(client.size, 10);
  client.write({ practice: 100 });
  client.write({ practice: 15 });
  await client.refresh();
  assert.equal(client.size, 15);
  assert.deepEqual(sent, [15]);
});

test('another tab saving a cursor cannot erase a pending choice or revive a resolved one', async () => {
  const shared = new MemoryStorage();
  const a = device(first, shared);
  const b = device(first, shared);
  const remote = device();
  await Promise.all([a.refresh(), b.refresh(), remote.refresh()]);
  remote.write({ 'known:bat.n.01': true });
  await remote.refresh();
  remote.write({ 'known:bat.n.01': false });
  await remote.refresh();
  a.write({ 'known:bat.n.01': true });
  await a.refresh();
  assert.equal(a.conflicts['known:bat.n.01'], true);
  b.write({ cursor: 'cat.n.01' });
  await b.refresh();
  assert.equal(device(first, shared).conflicts['known:bat.n.01'], true);
  await b.refresh();
  assert.equal(b.conflicts['known:bat.n.01'], true);
  a.resolve('known:bat.n.01', false);
  b.write({ cursor: 'owl.n.01' });
  await b.refresh();
  assert.deepEqual(device(first, shared).conflicts, {});
  await b.refresh();
  assert.deepEqual(b.conflicts, {});
});

test('a rejected sense ID cannot strand valid offline edits on reload', async () => {
  const storage = new MemoryStorage();
  const prefix = 'talesaurus.v0.' + second + '.edit.';
  for (const [time, changes] of [
    { cursor: { value: 'ice cream.n.01' } },
    { 'known:bat (club).n.01': { value: true }, 'known:bee.n.01': { value: true } },
    { cursor: { value: 'bee.n.01' } },
  ].entries()) {
    const operation = crypto.randomUUID();
    storage.setItem(prefix + operation, JSON.stringify({ operation, time, changes }));
  }
  const client = device(second, storage);
  try {
    await client.refresh();
    assert.equal(client.error, false);
    assert.equal(client.queue.length, 0);
    assert.equal(device(second, storage).queue.length, 0);
    const kept = await transact(db, second, { learner: second });
    assert.equal(kept.fields['known:bee.n.01']?.value, true);
    assert.equal(kept.fields.cursor?.value, 'bee.n.01');
  } finally {
    client.close();
  }
});

test('new invalid IDs never enter the queue, even alongside valid edits', async () => {
  const client = device();
  try {
    client.write({ cursor: 'ice cream.n.01', ['known:' + 'x'.repeat(97)]: true });
    client.write({ 'known:ice (pack).n.01': true, 'known:tree.n.01': true });
    await client.refresh();
    assert.equal(client.error, false);
    assert.equal(client.queue.length, 0);
    assert.equal(client.confirmed['known:tree.n.01']?.value, true);
  } finally {
    client.close();
  }
});

test('late replay of a resolved offline edit cannot reopen the conflict', async () => {
  const shared = new MemoryStorage();
  const operation = crypto.randomUUID();
  const key = 'known:oak.n.01';
  shared.setItem(
    'talesaurus.v0.' + first + '.edit.' + operation,
    JSON.stringify({ operation, time: 1, changes: { [key]: { value: true } } }),
  );
  const result = { fields: { [key]: { value: false, id: 'newer' } }, conflicts: { [key]: true } };
  let release: (reply: SyncReply) => void = () => {};
  const delayed = device(first, shared, () => new Promise((resolve) => (release = resolve)));
  const fast = device(first, shared, async () => result);
  const waiting = delayed.refresh();
  await fast.refresh();
  fast.resolve(key, false);
  release(result);
  await waiting;
  assert.deepEqual(delayed.conflicts, {});
  assert.deepEqual(device(first, shared).conflicts, {});
});
