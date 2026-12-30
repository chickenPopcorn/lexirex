import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openPreview, transact, previewIds } from '../local-db.js';
import { Progress, nextCard, activeWords } from '../sync.js';

let db;
const [first, second] = previewIds;
class Storage extends Map {
  get length() {
    return this.size;
  }
  key(i) {
    return [...this.keys()][i];
  }
  getItem(k) {
    return this.get(k) ?? null;
  }
  setItem(k, v) {
    this.set(k, v);
  }
  removeItem(k) {
    this.delete(k);
  }
}
function device(id = first, storage = new Storage(), request = (p) => transact(db, id, p)) {
  return new Progress({ id }, request, storage);
}
before(async () => {
  db = await openPreview();
});
after(async () => {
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
        changes: { grade: { value: '7' } },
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
  await Promise.all([a.running, b.running]);
  await Promise.all([a.refresh(), b.refresh(), other.refresh()]);
  assert.deepEqual(a.values, b.values);
  assert.deepEqual(a.values, { grade: 'K', 'known:old': true, 'known:two': true });
  assert.deepEqual(other.values, {});
});
test('lost response, reload and retry do not undo a newer save', async () => {
  const storage = new Storage();
  const offline = device(first, storage, async (p) => {
    await transact(db, first, p);
    throw Error('Disconnected');
  });
  offline.write({ 'known:one': true });
  await offline.running;
  assert.equal(offline.queue.length, 1);
  offline.close();
  const latest = device();
  await latest.refresh();
  latest.write({ 'known:one': false });
  await latest.running;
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
  await a.running;
  a.write({ 'known:two': true });
  await a.running;
  b.write({ cursor: 'two', 'known:two': false, 'known:three': true });
  await b.running;
  assert.equal(b.values.cursor, 'one');
  assert.equal(b.values['known:three'], true);
  assert.equal(b.values['known:two'], true);
  assert.deepEqual(b.conflicts, { 'known:two': false });
  b.resolve('known:two', false);
  await b.running;
  await a.refresh();
  assert.equal(a.values['known:two'], false);
  assert.deepEqual(b.conflicts, {});
});
test('empty, removed, remembered, and wrapped cursor', () => {
  const cards = ['one', 'two', 'three'].map((id) => ({ id }));
  assert.equal(nextCard(cards, 'two', (c) => c.id !== 'two').id, 'three');
  assert.equal(nextCard(cards, 'three', (c) => c.id !== 'three').id, 'one');
  assert.equal(nextCard(cards, 'gone', () => true).id, 'one');
  assert.equal(
    nextCard(cards, 'one', () => false),
    undefined,
  );
});

test('legacy choices cannot hide grade words or reset the learner’s place', async () => {
  const storage = new Storage();
  const account = { id: 'returning' };
  const prefix = 'talesaurus.v0.returning.';
  storage.setItem(prefix + 'conflicts', JSON.stringify({ 'member:a': true, 'known:b': true }));
  storage.setItem(
    prefix + 'edit.old',
    JSON.stringify({ operation: 'old', changes: { 'member:b': { value: false } } }),
  );
  const fields = {
    'member:a': { value: true },
    'member:b': { value: false },
    'known:a': { value: true },
    grade: { value: 'K' },
    cursor: { value: 'c' },
  };
  const client = new Progress(
    account,
    async (req) => {
      assert.equal(req.operation, undefined);
      return { fields, conflicts: {} };
    },
    storage,
  );
  await client.refresh();
  const deck = ['a', 'b', 'c'].map((id) => ({ id }));
  assert.deepEqual(activeWords(deck, client.values), deck.slice(1));
  assert.deepEqual(client.values, { grade: 'K', 'known:a': true, cursor: 'c' });
  assert.deepEqual(client.conflicts, { 'known:b': true });
  assert.equal(storage.getItem(prefix + 'edit.old'), null);
});

test('another tab saving a cursor cannot erase a pending choice or revive a resolved one', async () => {
  const shared = new Storage();
  const a = device(first, shared);
  const b = device(first, shared);
  const remote = device();
  await Promise.all([a.refresh(), b.refresh(), remote.refresh()]);
  remote.write({ 'known:bat.n.01': true });
  await remote.running;
  remote.write({ 'known:bat.n.01': false });
  await remote.running;
  a.write({ 'known:bat.n.01': true });
  await a.running;
  assert.equal(a.conflicts['known:bat.n.01'], true);
  b.write({ cursor: 'cat.n.01' });
  await b.running;
  assert.equal(device(first, shared).conflicts['known:bat.n.01'], true);
  await b.refresh();
  assert.equal(b.conflicts['known:bat.n.01'], true);
  a.resolve('known:bat.n.01', false);
  b.write({ cursor: 'owl.n.01' });
  await b.running;
  assert.deepEqual(device(first, shared).conflicts, {});
  await b.refresh();
  assert.deepEqual(b.conflicts, {});
});

test('a rejected sense ID cannot strand valid offline edits on reload', async () => {
  const storage = new Storage();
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
    const saved = await transact(db, second, { learner: second });
    assert.equal(saved.fields['known:bee.n.01'].value, true);
    assert.equal(saved.fields.cursor.value, 'bee.n.01');
  } finally {
    client.close();
  }
});

test('new invalid IDs never enter the queue, even alongside valid edits', async () => {
  const client = device();
  try {
    client.write({ cursor: 'ice cream.n.01', ['known:' + 'x'.repeat(97)]: true });
    client.write({ 'known:ice (pack).n.01': true, 'known:tree.n.01': true });
    await client.running;
    assert.equal(client.error, false);
    assert.equal(client.queue.length, 0);
    assert.equal(client.confirmed['known:tree.n.01'].value, true);
  } finally {
    client.close();
  }
});

test('late replay of a resolved offline edit cannot reopen the conflict', async () => {
  const shared = new Storage();
  const operation = crypto.randomUUID();
  const key = 'known:oak.n.01';
  shared.setItem(
    'talesaurus.v0.' + first + '.edit.' + operation,
    JSON.stringify({ operation, time: 1, changes: { [key]: { value: true } } }),
  );
  const result = { fields: { [key]: { value: false, id: 'newer' } }, conflicts: { [key]: true } };
  let release;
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
