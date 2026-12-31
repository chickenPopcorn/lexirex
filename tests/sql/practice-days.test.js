import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  daily,
  finish,
  live,
  openPreview,
  other,
  owner,
  practice,
  queryAs,
  run,
  sql,
  storage,
  x,
  y,
  z,
} from './database';

const uuid = () => crypto.randomUUID();

const refuses = async (db, name, message) => {
  await assert.rejects(run(db, name), message);
  await db.exec('rollback');
};

const catalog = async (db, id = owner) =>
  (await queryAs(db, id, 'select public.talesaurus_catalog() as data'))[0].data;
const sync = async (
  db,
  changes,
  { id = owner, operation = changes ? uuid() : null, app = 'talesaurus' } = {},
) =>
  (
    await queryAs(
      db,
      id,
      `select public.${app}_sync(learner=>$1,operation=>$2,changes=>$3::jsonb) as data`,
      [id, operation, typeof changes === 'string' ? changes : JSON.stringify(changes ?? {})],
    )
  )[0].data;
const hit = (sense) => ({ sense, correct: true });
const slip = (sense) => ({ sense, correct: false });

const rounds = async (db) =>
  (
    await db.query(
      `select id,activity,day::text,(completed_at at time zone 'utc')::date::text as uploaded
   from talesaurus.practice_sessions order by completed_at,id`,
    )
  ).rows;
const daysFromNow = async (db, n) =>
  (await db.query("select ((now() at time zone 'utc')::date+$1::integer)::text as day", [n]))
    .rows[0].day;
const signatures = async (db, name) =>
  (
    await db.query(
      `select oid::regprocedure::text as id from pg_proc
   where pronamespace='public'::regnamespace and proname=$1`,
      [name],
    )
  ).rows.map((r) => r.id);

// Rows, columns, checks, grants, functions and policies, read without the migration.
async function state(db) {
  const tables = {};
  for (const { id, ...table } of (
    await db.query(`select c.oid::regclass::text as id, c.relrowsecurity, c.relacl::text,
      (select jsonb_agg(jsonb_build_array(attname,atttypid::regtype,attnotnull) order by attnum) from pg_attribute
        where attrelid=c.oid and attnum>0 and not attisdropped) as columns,
      (select jsonb_agg(conname||' '||pg_get_constraintdef(oid) order by conname) from pg_constraint
        where conrelid=c.oid) as rules
    from pg_class c where relkind='r' and relnamespace='talesaurus'::regnamespace`)
  ).rows)
    tables[id] = {
      ...table,
      data: (await db.query(`select to_jsonb(r) as row from ${id} r order by r::text`)).rows,
    };
  const functions = Object.fromEntries(
    (
      await db.query(`select oid::regprocedure::text as id,
      pg_get_functiondef(oid) as body, proacl::text, pg_get_userbyid(proowner) as owner from pg_proc
    where pronamespace='talesaurus'::regnamespace or (pronamespace='public'::regnamespace and proname ~ '^(talesaurus|lexirex)_')`)
    ).rows.map(({ id, ...f }) => [id, f]),
  );
  const policies = (
    await db.query("select * from pg_policies where schemaname='storage' order by policyname")
  ).rows;
  return { tables, functions, policies };
}

for (const contexts of [true, false])
  for (const retired of [false, true])
    test(`010 applies ${contexts ? 'with' : 'without'} 007 and ${retired ? 'after' : 'before'} 009, and old clients keep working`, async (t) => {
      const db = await live(t.onTestFinished, { contexts, retired, applied: false });
      const before = await state(db);
      const [deck, saved] = [await catalog(db), await sync(db)];
      assert.equal('contextPhrase' in deck.deck[0], contexts);

      // A rehearsal leaves no trace, so the script neither commits nor changes the session.
      await db.exec('begin;' + (await sql(daily)));
      assert.equal((await db.query('show lock_timeout')).rows[0].lock_timeout, '5s');
      await db.exec('rollback');
      assert.deepEqual(await state(db), before);

      const heard = [];
      await db.listen('pgrst', (message) => heard.push(message));
      await run(db, daily);
      assert.deepEqual(heard, ['reload schema']);
      assert.equal((await db.query('show lock_timeout')).rows[0].lock_timeout, '0');
      const after = await state(db);
      for (const [id, table] of Object.entries(before.tables)) {
        const now = after.tables[id];
        const columns =
          {
            'talesaurus.learners': [
              ['practice', 'smallint', false],
              ['practice_version', 'uuid', false],
            ],
            'talesaurus.practice_sessions': [['day', 'date', true]],
          }[id] ?? [];
        const added = columns.map((c) => c[0]);
        const kept = now.data.map(({ row }) => ({
          row: Object.fromEntries(Object.entries(row).filter(([k]) => !added.includes(k))),
        }));
        assert.deepEqual(kept, table.data, id);
        assert.deepEqual(now.columns, [...table.columns, ...columns], id);
        assert.deepEqual(
          [now.relrowsecurity, now.relacl],
          [table.relrowsecurity, table.relacl],
          id,
        );
      }
      assert.deepEqual(after.policies, before.policies);
      assert.deepEqual(await catalog(db), deck);
      assert.deepEqual(await sync(db), saved);

      await refuses(db, daily, /already applied/);
      assert.deepEqual(await state(db), after);

      // PostgREST needs exactly one match for the four old names.
      assert.deepEqual(await signatures(db, 'talesaurus_finish'), [
        'talesaurus_finish(uuid,uuid,text,jsonb,date)',
      ]);
      await finish(db, [hit(y)]);
      assert.equal((await rounds(db)).length, 3);
      if (!retired) {
        const round = uuid();
        await finish(db, [hit(y)], { app: 'lexirex', round });
        await finish(db, [hit(y)], { round });
        assert.equal((await rounds(db)).length, 4);
        assert.deepEqual(await sync(db, null, { app: 'lexirex' }), saved);
        await run(db, 'migrations/009_retire_lexirex');
      }
      for (const { day, uploaded } of await rounds(db)) assert.equal(day, uploaded);
      assert.deepEqual(await signatures(db, 'lexirex_finish'), []);
      await finish(db, [hit(y)]);
      assert.deepEqual((await practice(db))[y], [[await daysFromNow(db, 0), true, false]]);
    });

test('010 needs 008', async (t) => {
  const db = await openPreview();
  t.onTestFinished(() => db.close());
  await db.exec(storage);
  for (const file of ['002_content', '003_private_decks', '004_library'])
    await db.exec(await sql('migrations/' + file));
  await run(db, 'migrations/005_cutover');
  await refuses(db, daily, /Apply 008 first/);
  await refuses(db, 'rollback_010', /Nothing to roll back/);
});

test('days without a client date use UTC, whatever the time zone of the session', async (t) => {
  // At any hour, at least one of these zones is on a different date from UTC.
  for (const zone of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
    const db = await live(t.onTestFinished, { applied: false });
    await db.exec(`set time zone '${zone}'`);
    await run(db, daily);
    assert.deepEqual(
      (await rounds(db)).map((r) => r.day),
      ['2026-01-01', '2026-01-02'],
    );
    await finish(db, [hit(y)]);
    await finish(db, [hit(y)], { day: null });
    const latest = (await rounds(db)).slice(2);
    assert.equal(latest.length, 2);
    for (const { day, uploaded } of latest) assert.equal(day, uploaded);
  }
});

test('a round keeps the day it was finished, within bounds, and a repeat changes nothing', async (t) => {
  const db = await live(t.onTestFinished);
  const old = await rounds(db);
  for (const n of [-61, 2])
    await assert.rejects(finish(db, [hit(y)], { day: await daysFromNow(db, n) }), {
      code: '22008',
      message: /Invalid practice day/,
    });
  for (const day of ['infinity', '-infinity'])
    await assert.rejects(finish(db, [hit(y)], { day }), /Invalid practice day/);
  await assert.rejects(
    finish(db, [slip(y)], { day: await daysFromNow(db, 0) }),
    /Invalid practice results/,
  );
  await assert.rejects(
    finish(db, [hit('unknown')], { day: await daysFromNow(db, 0) }),
    /Invalid practice results/,
  );
  await assert.rejects(
    finish(db, [{ correct: true, guess: 'hidden' }]),
    /Invalid practice results/,
  );
  await assert.rejects(finish(db, [hit(y)], { game: 'chess' }), /check constraint/);
  assert.deepEqual(await rounds(db), old);

  const days = [await daysFromNow(db, -60), await daysFromNow(db, -1), await daysFromNow(db, 1)];
  for (const day of days) await finish(db, [hit(y)], { day });
  assert.deepEqual(
    (await practice(db))[y],
    days.map((day) => [day, true, false]),
  );

  // A lost reply makes the client send the same round again, perhaps much later.
  const round = uuid();
  await finish(db, [slip(z), hit(z)], { round, day: days[1] });
  const saved = await state(db);
  await finish(db, [slip(z), hit(z)], { round, day: days[1] });
  await finish(db, [hit(z)], { round, day: days[2] });
  await finish(db, [hit(z)], { round, day: '2020-01-01' });
  await finish(db, [hit(z)], { round });
  assert.deepEqual((await state(db)).tables, saved.tables);
  assert.deepEqual((await practice(db))[z], [[days[1], false, false]]);
});

test('practice sums up every Listen and Match attempt at a word by day', async (t) => {
  const db = await live(t.onTestFinished);
  await db.exec('delete from talesaurus.practice_sessions');
  assert.deepEqual(await practice(db), {});
  const [d1, d2, d3, d4] = await Promise.all([-4, -3, -2, -1].map((n) => daysFromNow(db, n)));
  const play = (day, game, ...results) => finish(db, results, { day, game });

  // Only other games, or attempts without a word, leave nothing behind.
  for (const game of ['spell', 'meaning', 'odd', 'relations'])
    await play(d1, game, slip(z), hit(z));
  await play(d1, 'match', { correct: false }, { sense: null, correct: true });
  assert.deepEqual(await practice(db), {});

  // Uploaded out of order. The last day comes first.
  await play(d4, 'match', hit(x));
  await play(d4, 'listen', hit(x));
  // A slip in Listen counts against a clean Match on the same day, in either order.
  await play(d1, 'listen', slip(x), hit(x), hit(y));
  await play(d1, 'match', hit(x), hit(y));
  await play(d2, 'match', slip(y), hit(x), hit(y));
  await play(d2, 'listen', hit(y));
  // Listen alone is not finished. A spelling slip that day does not matter.
  await play(d3, 'listen', hit(x));
  await play(d3, 'spell', slip(x), hit(x));
  // A slip in a second round of the same game counts too.
  await play(d3, 'match', hit(y));
  await play(d3, 'match', slip(y), hit(y));
  assert.deepEqual(await practice(db), {
    [x]: [
      [d1, false, true],
      [d2, true, true],
      [d3, true, false],
      [d4, true, true],
    ],
    [y]: [
      [d1, true, true],
      [d2, false, true],
      [d3, false, true],
    ],
  });
  // The dates do not follow the session's date format.
  await db.exec("set datestyle='SQL, DMY'");
  assert.equal((await practice(db))[x][0][0], d1);
});

test('practice belongs to one signed-in account with a deck', async (t) => {
  const db = await live(t.onTestFinished);
  const denied = { code: '42501', message: /Wrong account/ };
  const blocked = { code: '42501', message: /permission denied/ };
  await assert.rejects(practice(db, other), denied);
  await assert.rejects(finish(db, [hit(x)], { id: other, day: null }), denied);
  // With a deck, the second account still sees and changes only its own rounds.
  await db.query("insert into talesaurus.deck_access values($1,'K')", [other]);
  await sync(db, null, { id: other });
  assert.deepEqual(await practice(db, other), {});
  await finish(db, [hit(z)], { id: other });
  assert.deepEqual(Object.keys(await practice(db, other)), [z]);
  assert.deepEqual(Object.keys(await practice(db)), [x]);
  for (const learner of [owner, null]) {
    await assert.rejects(practice(db, other, learner), denied);
    await assert.rejects(finish(db, [hit(x)], { id: other, learner, day: null }), denied);
  }
  await assert.rejects(practice(db, null, owner), blocked);
  await assert.rejects(finish(db, [hit(x)], { id: null, learner: owner, day: null }), blocked);
  await assert.rejects(queryAs(db, owner, 'select * from talesaurus.practice_sessions'), blocked);
  await db.query('delete from talesaurus.deck_access where account=$1', [owner]);
  await assert.rejects(practice(db), denied);

  const settings = (
    await db.query(`select proname,prosecdef,provolatile,proconfig from pg_proc
    where proname in ('talesaurus_finish','talesaurus_practice') order by 1`)
  ).rows;
  assert.deepEqual(settings, [
    {
      proname: 'talesaurus_finish',
      prosecdef: true,
      provolatile: 'v',
      proconfig: ['search_path=""'],
    },
    {
      proname: 'talesaurus_practice',
      prosecdef: true,
      provolatile: 's',
      proconfig: ['search_path=""'],
    },
  ]);
});

test('the practice size syncs like grade and stays out of the way until it is set', async (t) => {
  const db = await live(t.onTestFinished);
  const start = await sync(db);
  assert.deepEqual(
    Object.keys(start.fields).sort(),
    ['cursor', 'grade', 'known:' + x, 'known:' + y].sort(),
  );
  for (const value of [
    '"5"',
    '1',
    '0',
    '7',
    '20',
    '-5',
    '5.5',
    'null',
    'true',
    '[5]',
    '{"value":5}',
  ])
    await assert.rejects(
      sync(db, `{"practice":{"value":${value}}}`),
      /Invalid learner field/,
      value,
    );
  assert.deepEqual(await sync(db), start);

  const operation = uuid();
  const first = { practice: { value: 10, base: null } };
  const saved = await sync(db, first, { operation });
  assert.deepEqual(saved, {
    fields: { ...start.fields, practice: { value: 10, id: operation } },
    conflicts: {},
  });
  assert.deepEqual(await sync(db, first, { operation }), saved);
  assert.deepEqual(await sync(db), saved);

  // Another device that missed the change. A different size is a conflict, the same one is not.
  assert.deepEqual(await sync(db, { practice: { value: 15, base: null } }), {
    ...saved,
    conflicts: { practice: 15 },
  });
  assert.deepEqual(await sync(db, { practice: { value: 5, base: uuid() } }), {
    ...saved,
    conflicts: { practice: 5 },
  });
  assert.deepEqual(await sync(db, { practice: { value: 10, base: null } }), saved);

  // The size and a known word can change together. Each keeps its own version.
  const [next, known] = [uuid(), 'known:' + x];
  const both = await sync(
    db,
    {
      practice: { value: 15, base: operation },
      [known]: { value: true, base: start.fields[known].id },
    },
    { operation: next },
  );
  assert.deepEqual(both, {
    conflicts: {},
    fields: {
      ...start.fields,
      practice: { value: 15, id: next },
      [known]: { value: true, id: next },
    },
  });
  // An edit from an older client leaves the size alone.
  const moved = await sync(
    db,
    { cursor: { value: y, base: start.fields.cursor.id } },
    { app: 'lexirex' },
  );
  assert.deepEqual(moved.fields.practice, { value: 15, id: next });
  // JSON has one number type, so 5.0 is 5.
  const five = await sync(db, `{"practice":{"value":5.0,"base":"${next}"}}`);
  assert.equal(five.fields.practice.value, 5);

  assert.deepEqual((await sync(db, null, { id: other })).fields, {});
  await sync(db, { practice: { value: 10, base: null } }, { id: other });
  assert.deepEqual((await sync(db)).fields, five.fields);
  await assert.rejects(db.query('update talesaurus.learners set practice=7'), /check constraint/);
  await assert.rejects(
    db.query('update talesaurus.learners set practice=null'),
    /check constraint/,
  );
});

for (const retired of [false, true])
  test(`the 010 rollback restores the shape 008 left, ${retired ? 'after' : 'before'} 009, and can be repeated`, async (t) => {
    const db = await live(t.onTestFinished, { retired, applied: false });
    const before = await state(db);
    await refuses(db, 'rollback_010', /Nothing to roll back/);
    await run(db, daily);
    const start = await sync(db);
    const edited = await sync(db, {
      practice: { value: 10, base: null },
      ['known:' + x]: { value: true, base: start.fields['known:' + x].id },
    });
    await finish(db, [slip(z), hit(z)], { day: await daysFromNow(db, -3) });
    const applied = await state(db);

    // 008 cannot be undone first, and a later migration has to be undone before 010.
    await refuses(db, 'rollback_008', /does not exist/);
    for (const table of [
      'learners',
      'learner_word_progress',
      'practice_sessions',
      'practice_attempts',
    ]) {
      await db.exec(`alter table talesaurus.${table} add column later text`);
      await refuses(
        db,
        'rollback_010',
        new RegExp(`later migration first. It added talesaurus.${table}.later`),
      );
      await db.exec(`alter table talesaurus.${table} drop column later`);
    }
    assert.deepEqual(await state(db), applied);

    const heard = [];
    await db.listen('pgrst', (message) => heard.push(message));
    await run(db, 'rollback_010');
    assert.deepEqual(heard, ['reload schema']);
    const restored = await state(db);
    assert.deepEqual(restored.functions, before.functions);
    assert.deepEqual(restored.policies, before.policies);
    for (const [id, { data, ...shape }] of Object.entries(restored.tables)) {
      const { data: old, ...original } = before.tables[id];
      assert.deepEqual(shape, original, id);
      // Everything saved under 010 is still there, except its three new columns.
      const kept = applied.tables[id].data.map(
        ({ row: { day, practice, practice_version, ...row } }) => ({ row }),
      );
      assert.deepEqual(data, kept, id);
    }
    assert.equal(restored.tables['talesaurus.practice_attempts'].data.length, 4);
    const { practice: size, ...others } = edited.fields;
    assert.equal(size.value, 10);
    assert.deepEqual(await sync(db), { fields: others, conflicts: {} });
    await assert.rejects(sync(db, { practice: { value: 5 } }), /Invalid learner field/);
    await finish(db, [hit(y)]);
    await assert.rejects(finish(db, [hit(y)], { id: null, learner: owner }), /permission denied/);

    // The day now comes from the upload time, as it does for every older round.
    await run(db, daily);
    for (const { day, uploaded } of await rounds(db)) assert.equal(day, uploaded);
    assert.deepEqual((await practice(db))[z], [[await daysFromNow(db, 0), false, false]]);
    assert.deepEqual((await sync(db)).fields, others);
    await run(db, 'rollback_010', 'rollback_008');
    await run(db, 'migrations/008_talesaurus', daily);
    assert.equal((await rounds(db)).length, 4);
  });
