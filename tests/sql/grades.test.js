import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  addWord,
  finish,
  graded,
  live,
  other,
  owner,
  phrased,
  practice,
  queryAs,
  run,
  sql,
  state,
  x,
  y,
} from './database';

const uuid = () => crypto.randomUUID();
const late = 'ballet.n.01';
const call = async (db, name, args = '', values = [], id = owner) =>
  (await queryAs(db, id, `select public.talesaurus_${name}(${args}) as data`, values))[0].data;
const grades = (db, id) => call(db, 'grades', '', [], id);
const catalog = (db, level, id) =>
  level === undefined
    ? call(db, 'catalog', '', [], id)
    : call(db, 'catalog', 'level=>$1', [level], id);
const sync = (db, changes, { id = owner, operation = changes ? uuid() : null } = {}) =>
  call(
    db,
    'sync',
    'learner=>$1,operation=>$2,changes=>$3::jsonb',
    [id, operation, JSON.stringify(changes ?? {})],
    id,
  );
const refuses = async (db, name, message) => {
  await assert.rejects(run(db, name), message);
  await db.exec('rollback');
};

for (const contexts of [true, false])
  test(`011 applies ${contexts ? 'with' : 'without'} 007, and old calls answer as before`, async (t) => {
    const db = await live(t.onTestFinished, { contexts, retired: true });
    const before = await state(db);
    const [deck, saved, days] = [await catalog(db), await sync(db), await practice(db)];

    // A rehearsal leaves no trace.
    await db.exec('begin;' + (await sql(graded)) + 'rollback;');
    assert.deepEqual(await state(db), before);

    await run(db, graded);
    const after = await state(db);
    // Only the list of grades and who may read them grew.
    for (const [id, table] of Object.entries(before.tables)) {
      const grew = ['talesaurus.grades', 'talesaurus.deck_access'].includes(id);
      assert.equal(after.tables[id].data.length, table.data.length + (grew ? 1 : 0), id);
      if (!grew) assert.deepEqual(after.tables[id], table, id);
    }
    assert.deepEqual(after.policies, before.policies);
    for (const id of ['talesaurus_sync(uuid,uuid,jsonb)', 'talesaurus_practice(uuid)']) {
      assert.equal(after.functions[id].proacl, before.functions[id].proacl);
      assert.equal(after.functions[id].owner, before.functions[id].owner);
    }
    // The published client and Worker send no grade until the new ones are out.
    assert.deepEqual(await catalog(db), deck);
    assert.deepEqual(await catalog(db, 'K'), deck);
    assert.equal('contextPhrase' in deck.deck[0], contexts);
    assert.deepEqual(await sync(db), saved);
    assert.deepEqual(await practice(db), days);
    assert.deepEqual(await grades(db), [
      { id: 'K', label: 'Kindergarten', words: 3 },
      { id: '1', label: 'Grade 1', words: 0 },
    ]);
    await refuses(db, graded, /already applied/);
    await refuses(db, 'rollback_010', /Run rollback_011/);
    assert.deepEqual(await state(db), after);
  });

test('011 needs 010', async (t) => {
  const db = await live(t.onTestFinished, { applied: false });
  await refuses(db, graded, /Apply 010 first/);
  await refuses(db, 'rollback_011', /Nothing to roll back/);
});

test('each grade has its own cards, and a word keeps one answer in both', async (t) => {
  const db = await live(t.onTestFinished);
  await run(db, graded);
  const start = await sync(db);
  const unknown = { ['known:' + late]: { value: true, base: null } };
  await assert.rejects(sync(db, unknown), /Sense not in this deck/);
  await addWord(db, '1', late);
  // A word can belong to two grades.
  await addWord(db, '1', x, 2);

  const ids = async (level) => (await catalog(db, level)).deck.map((card) => card.id);
  assert.deepEqual((await ids('K')).length, 3);
  assert.deepEqual(await ids('1'), [late, x]);
  assert.match((await catalog(db, '1')).deck[0].src, /^media\/1\//);
  assert.match((await catalog(db, 'K')).deck[0].src, /^media\/K\//);
  assert.deepEqual(await grades(db), [
    { id: 'K', label: 'Kindergarten', words: 3 },
    { id: '1', label: 'Grade 1', words: 2 },
  ]);

  const operation = uuid();
  const moved = await sync(
    db,
    { ...unknown, grade: { value: '1', base: start.fields.grade.id } },
    { operation },
  );
  assert.deepEqual(moved, {
    conflicts: {},
    fields: {
      ...start.fields,
      grade: { value: '1', id: operation },
      ['known:' + late]: { value: true, id: operation },
    },
  });
  // Kindergarten words still save while Grade 1 is chosen.
  await sync(db, { ['known:' + y]: { value: false, base: start.fields['known:' + y].id } });
  await finish(db, [{ sense: late, correct: true }], { game: 'match' });
  assert.deepEqual(Object.keys(await practice(db)).sort(), [late, x].sort());
  await assert.rejects(
    finish(db, [{ sense: 'nothing.n.01', correct: true }]),
    /Invalid practice results/,
  );
  // An older choice on another device does not win.
  assert.deepEqual(
    (await sync(db, { grade: { value: 'K', base: start.fields.grade.id } })).conflicts,
    { grade: 'K' },
  );
});

test('a grade needs access, and nothing opens without a sign-in', async (t) => {
  const db = await live(t.onTestFinished);
  await run(db, graded);
  await addWord(db, '1', late);
  assert.deepEqual(await grades(db, other), []);
  for (const level of [undefined, 'K', '1', '2', '', null, "' or true --"])
    assert.equal(await catalog(db, level, other), null);
  for (const level of ['2', '', null, 'k']) assert.equal(await catalog(db, level), null);
  for (const value of ['2', '', 'k', '01', null, 1, true, ['1'], { value: '1' }])
    await assert.rejects(
      sync(db, { grade: { value, base: null } }),
      /Invalid learner field/,
      JSON.stringify(value),
    );
  await assert.rejects(
    sync(db, { grade: { value: '1', base: null } }, { id: other }),
    /Invalid learner field/,
  );
  // Setting up the book still works before a deck is assigned.
  await sync(db, { grade: { value: 'K', base: null } }, { id: other });

  // One grade alone is enough for practice, and only its words.
  await db.query("insert into talesaurus.deck_access values($1,'1')", [other]);
  await finish(db, [{ sense: late, correct: true }], { id: other });
  await assert.rejects(
    finish(db, [{ sense: x, correct: true }], { id: other }),
    /Invalid practice/,
  );
  assert.deepEqual(await practice(db, other), { [late]: (await practice(db, other))[late] });
  assert.deepEqual(
    (await grades(db, other)).map((g) => g.id),
    ['1'],
  );

  for (const call of ['grades()', 'catalog()', "catalog('1')"])
    await assert.rejects(
      queryAs(db, null, 'select public.talesaurus_' + call),
      /permission denied/,
    );
  for (const call of ["can_read('K')", "can_read_sense('x')"])
    await assert.rejects(queryAs(db, owner, 'select talesaurus.' + call), /permission denied/);
  await assert.rejects(db.query("insert into talesaurus.grades values('13','x')"), /check/);
});

test('the grades list runs in school order', async (t) => {
  const db = await live(t.onTestFinished);
  await run(db, graded);
  await db.query("insert into talesaurus.grades values('10','Grade 10'),('2','Grade 2')");
  await db.query("insert into talesaurus.deck_access values($1,'10'),($1,'2')", [owner]);
  assert.deepEqual(
    (await grades(db)).map((g) => g.id),
    ['K', '1', '2', '10'],
  );
});

test('the 011 rollback restores 010, keeps saved words, and can be repeated', async (t) => {
  const db = await live(t.onTestFinished);
  const before = await state(db);
  await run(db, graded);
  const { fields } = await sync(db);
  await addWord(db, '1', late);
  await refuses(db, 'rollback_011', /A later grade has words/);
  for (const table of ['assets', 'grade_words'])
    await db.exec(`delete from talesaurus.${table} where grade='1'`);
  await db.query('delete from talesaurus.word_senses where id=$1', [late]);
  await db.query("delete from talesaurus.words where spelling='ballet'");
  await run(db, 'rollback_011');
  assert.deepEqual(await state(db), before);

  await run(db, graded);
  await sync(db, { grade: { value: '1', base: fields.grade.id } });
  await run(db, 'rollback_011');
  const back = await sync(db);
  assert.equal(back.fields.grade.value, 'K');
  assert.deepEqual({ ...back.fields, grade: 0 }, { ...fields, grade: 0 });
  assert.deepEqual((await state(db)).functions, before.functions);
});

const batch = (...words) => ({
  cards: words.map(([id, contextPhrase], i) => ({
    id,
    spelling: id.split('.')[0],
    wordBreaks: id.split('.')[0],
    ipa: 'test',
    gloss: 'test',
    alt: 'test',
    ordinal: i + 1,
    ...(contextPhrase && { contextPhrase }),
  })),
  assets: words.flatMap(([id]) =>
    ['src', 'voice', 'meaningVoice'].map((slot) => ({
      sense_id: id,
      slot,
      sha256: 'b'.repeat(64),
      bytes: 1,
      path: 'media/1/' + 'b'.repeat(64) + (slot === 'src' ? '.webp' : '.mp3'),
      mime: slot === 'src' ? 'image/webp' : 'audio/mpeg',
    })),
  ),
});
const append = async (db, pack, prior = 0) => {
  await db.exec('begin;' + (await sql('append_words')));
  try {
    await db.query("select pg_temp.append_words('1',$1::jsonb,$2,$3)", [
      JSON.stringify(pack),
      prior,
      pack.cards.length,
    ]);
    for (const part of ['word_breaks', 'context_phrases'])
      await db.query(`select talesaurus.apply_${part}($1::jsonb)`, [JSON.stringify(pack.cards)]);
    await db.exec('commit');
  } catch (error) {
    await db.exec('rollback');
    throw error;
  }
};

for (const contexts of [true, false])
  test(`Grade 1 words arrive ${contexts ? 'with' : 'without'} 007 and leave Kindergarten alone`, async (t) => {
    const db = await live(t.onTestFinished, { contexts, retired: true });
    await refuses(db, phrased, /Apply 011 first/);
    await run(db, graded);
    const [kinder, saved] = [await catalog(db), await sync(db)];
    const grants = (await state(db)).functions['talesaurus_catalog(text)'].proacl;
    await run(db, phrased);
    await run(db, phrased); // A second run changes nothing.
    assert.deepEqual((await state(db)).functions['talesaurus_catalog(text)'].proacl, grants);
    const named = (deck) => deck.map((card) => ({ contextPhrase: null, ...card }));
    assert.deepEqual(await catalog(db), { ...kinder, deck: named(kinder.deck) });

    // The second word is spelled like a Kindergarten word and means something else.
    await append(db, batch([late], ['bat.v.01', 'bat the ball']));
    const { deck } = await catalog(db, '1');
    assert.deepEqual(
      deck.map(({ word, contextPhrase, wordBreaks }) => [word, contextPhrase, wordBreaks]),
      [
        ['ballet', null, 'ballet'],
        ['bat', 'bat the ball', 'bat'],
      ],
    );
    assert.deepEqual(await catalog(db), { ...kinder, deck: named(kinder.deck) });
    assert.deepEqual(await sync(db), saved);
    assert.deepEqual(
      (await grades(db)).map(({ id, words }) => [id, words]),
      [
        ['K', 3],
        ['1', 2],
      ],
    );
    // A sense stays in the grade that taught it first, and a wrong count stops the whole batch.
    await assert.rejects(append(db, batch([x]), 2), /duplicate key/);
    await assert.rejects(append(db, batch(['new.n.01'])), /Unexpected deck size/);
    await assert.rejects(append(db, batch(['new.n.01', 'an old thing']), 2), /check constraint/);
    assert.equal((await catalog(db, '1')).deck.length, 2);
  });
