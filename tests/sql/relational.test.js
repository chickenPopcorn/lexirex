import { readFile } from 'node:fs/promises';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { openPreview, previewIds, transact } from './database';

const sql = (name) => readFile(new URL('../../supabase/' + name + '.sql', import.meta.url), 'utf8');
const uuid = () => crypto.randomUUID();
const [owner, other] = previewIds;
const queryAs = async (db, user, statement, values = []) =>
  db.transaction(async (tx) => {
    if (user) await tx.query("select set_config('app.learner',$1,true)", [user]);
    await tx.exec(user ? 'set local role authenticated' : 'set local role anon');
    return (await tx.query(statement, values)).rows;
  });

// Stand in for Supabase, which also grants new public functions to every client role.
const storage = `
  create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[], avif_autodetection boolean default false);
  create table storage.objects(bucket_id text, name text, metadata jsonb);
  alter table storage.objects enable row level security;
  grant usage on schema storage,auth to anon, authenticated;
  grant select on storage.objects to anon,authenticated;
  alter default privileges in schema public grant execute on functions to anon,authenticated;
`;

// Migrations 001 to 005 with one learner.
async function library(t) {
  const db = await openPreview();
  t.onTestFinished(() => db.close());
  await db.exec(storage);
  for (const file of ['002_content', '003_private_decks'])
    await db.exec(await sql('migrations/' + file));
  const snapshot = process.env.TALESAURUS_REHEARSAL;
  const cards = ['cat.n.01', 'bat.n.01'].map((id, i) => ({
    id,
    spelling: id.split('.')[0],
    ipa: 'test',
    alt: 'test',
    gloss: 'test',
    ordinal: i + 1,
  }));
  const sha256 = 'a'.repeat(64);
  const pack = snapshot
    ? JSON.parse(await readFile(snapshot + '/metadata.json', 'utf8'))
    : {
        cards,
        assets: cards.flatMap(({ id }) =>
          ['src', 'voice', 'meaningVoice'].map((slot) => ({
            sense_id: id,
            slot,
            sha256,
            bytes: 1,
            path: 'media/K/' + sha256 + (slot === 'src' ? '.webp' : '.mp3'),
            mime: slot === 'src' ? 'image/webp' : 'audio/mpeg',
          })),
        ),
      };
  const [x, y] = pack.cards.map((card) => card.id);
  const original = snapshot
    ? JSON.parse(await readFile(snapshot + '/progress.json', 'utf8'))[0]
    : {
        fields: {
          grade: { value: 'K', id: uuid() },
          cursor: { value: x, id: uuid() },
          ['known:' + x]: { value: false, id: uuid() },
          ['known:' + y]: { value: true, id: uuid() },
        },
        receipts: [uuid()],
      };
  await db.query('insert into public.lexirex_progress values($1,$2::jsonb,$3::uuid[])', [
    owner,
    JSON.stringify(original.fields),
    original.receipts,
  ]);
  await db.exec(await sql('migrations/004_library'));
  await db.query('select lexirex.import_k($1,$2::jsonb)', [owner, JSON.stringify(pack)]);
  await db.exec('begin;' + (await sql('migrations/005_cutover')) + 'commit;');
  return { db, pack, original, x, y };
}

test('relational cutover keeps sync versions, privacy, completed rounds and rollback', async (t) => {
  const { db, pack, original, x, y } = await library(t);
  const get = (id = owner) => transact(db, id, { learner: id });
  const write = (changes, operation = uuid(), id = owner) =>
    transact(db, id, { learner: id, operation, changes });
  assert.deepEqual((await get()).fields, original.fields);
  assert.deepEqual((await get(other)).fields, {});
  await assert.rejects(transact(db, other, { learner: owner }), /Wrong account/);
  await assert.rejects(queryAs(db, other, 'select * from lexirex.learners'), /permission denied/);
  await assert.rejects(queryAs(db, null, 'select public.lexirex_catalog()'), /permission denied/);
  const catalog = async (id) =>
    (await queryAs(db, id, 'select public.lexirex_catalog() as data'))[0].data;
  assert.equal(await catalog(other), null);
  await db.exec(await sql('migrations/006_word_breaks'));
  const apply = (rows) =>
    db.query('select lexirex.apply_word_breaks($1::jsonb)', [JSON.stringify(rows)]);
  const row = { id: x, spelling: pack.cards[0].spelling };
  const printed = row.spelling.slice(0, 1) + '·' + row.spelling.slice(1);
  await assert.rejects(apply([{ ...row, wordBreaks: 'wrong' }]), /check constraint/);
  await assert.rejects(
    apply([
      { ...row, wordBreaks: printed },
      { ...row, wordBreaks: printed },
    ]),
    /duplicate/,
  );
  await assert.rejects(
    queryAs(db, owner, "select lexirex.apply_word_breaks('[]')"),
    /permission denied/,
  );
  await apply([{ ...row, wordBreaks: printed }]);
  await db.exec(await sql('migrations/007_context_phrases'));
  const contexts = (rows) =>
    db.query('select lexirex.apply_context_phrases($1::jsonb)', [JSON.stringify(rows)]);
  const phrase = { ...row, gloss: pack.cards[0].gloss, contextPhrase: 'my ' + row.spelling };
  await assert.rejects(contexts([{ ...phrase, gloss: 'different sense' }]), /mismatched/);
  await assert.rejects(
    contexts([{ ...phrase, contextPhrase: row.spelling + 's only' }]),
    /check constraint/,
  );
  await assert.rejects(
    contexts([{ ...phrase, contextPhrase: row.spelling + ' ' + row.spelling }]),
    /check constraint/,
  );
  await assert.rejects(contexts([phrase, phrase]), /duplicate/);
  await assert.rejects(
    queryAs(db, owner, "select lexirex.apply_context_phrases('[]')"),
    /permission denied/,
  );
  await contexts([phrase, { id: y }]);
  assert.equal(await catalog(other), null);
  const result = await catalog(owner);
  assert.equal(result.deck[0].contextPhrase, phrase.contextPhrase);
  assert.equal(result.deck[1].contextPhrase, null);
  assert.equal(result.deck[0].wordBreaks, printed);
  assert.equal(result.deck[0].word, row.spelling);
  assert.equal(result.deck[1].wordBreaks, null);
  assert.deepEqual(
    result.deck.map((c) => c.id),
    pack.cards.map((c) => c.id),
  );
  for (const a of pack.assets)
    assert.equal(
      a.sense_id ? result.deck.find((c) => c.id === a.sense_id)[a.slot] : result.extras[a.slot],
      a.path,
    );
  await db.exec("insert into storage.objects(bucket_id,name) values('lexirex','media/K/test')");
  const media = 'select * from storage.objects';
  assert.equal((await queryAs(db, owner, media)).length, 1);
  assert.equal((await queryAs(db, other, media)).length, 0);
  assert.equal((await queryAs(db, null, media)).length, 0);
  await assert.rejects(write({ cursor: { value: x } }, uuid(), other), /Sense not in/);
  await assert.rejects(write({ cursor: { value: 'unknown' } }), /Sense not in/);
  const key = 'known:' + x,
    old = original.fields[key];
  const change = {
    [key]: { value: !old?.value, base: old?.id },
    cursor: { value: y, base: original.fields.cursor.id },
  };
  assert.deepEqual((await write(change, original.receipts[0])).fields, original.fields);
  const operation = uuid();
  const saved = await write(change, operation);
  assert.equal(saved.fields[key].id, operation);
  assert.deepEqual(await write(change, operation), saved);
  const stale = await write({ [key]: { value: !!old?.value }, cursor: { value: x } });
  assert.deepEqual(stale.conflicts, { [key]: !!old?.value });
  assert.equal(stale.fields.cursor.value, y);
  const round = uuid();
  const finish = (id, answers) =>
    queryAs(db, id, "select public.lexirex_finish($1,$2,'listen',$3::jsonb)", [
      id,
      round,
      JSON.stringify(answers),
    ]);
  const answers = [
    { sense: x, correct: false },
    { sense: x, correct: true },
  ];
  await assert.rejects(finish(other, answers), /Wrong account/);
  await assert.rejects(finish(owner, answers.slice(0, 1)), /Invalid practice/);
  await assert.rejects(finish(owner, [{ correct: true, guess: 'hidden' }]), /Invalid practice/);
  await finish(owner, answers);
  await finish(owner, answers);
  assert.equal((await db.query('select count(*) n from lexirex.practice_attempts')).rows[0].n, 2);
  assert.deepEqual((await get()).fields, saved.fields);
  await db.exec(
    'begin;' + (await sql('rollback')) + (await sql('migrations/001_progress')) + 'commit;',
  );
  assert.deepEqual((await get()).fields, saved.fields);
  assert.equal(await catalog(owner), null);
});

const parts = ['catalog', 'sync', 'finish'];
const run = async (db, ...names) => {
  let script = '';
  for (const name of names) script += await sql(name);
  await db.exec('begin;' + script + 'commit;');
};
const refuses = async (db, name, message) => {
  await assert.rejects(run(db, name), message);
  await db.exec('rollback');
};
const rename = (value) => JSON.parse(JSON.stringify(value).replaceAll('lexirex', 'talesaurus'));

// Everything the rename must keep, read without the migration's own check.
async function state(db, app) {
  const rows = {};
  const tables = await db.query(
    `select c.oid::regclass::text as id, c.relname, c.relrowsecurity, c.relacl::text,
      pg_get_userbyid(c.relowner) as owner,
      (select jsonb_agg(pg_get_triggerdef(oid) order by tgname) from pg_trigger where tgrelid=c.oid and not tgisinternal) as triggers,
      (select jsonb_agg(conname||' '||pg_get_constraintdef(oid) order by conname) from pg_constraint where conrelid=c.oid) as rules
    from pg_class c where c.relkind='r' and (c.relnamespace=$1::regnamespace or c.oid=to_regclass('public.'||$1||'_progress'))
    order by c.relname`,
    [app],
  );
  for (const { id, ...table } of tables.rows)
    rows[id] = {
      ...table,
      data: (await db.query(`select to_jsonb(x) as row from ${id} x order by x::text`)).rows,
    };
  const functions = await db.query(
    `select oid::regprocedure::text as id, pg_get_functiondef(oid) as body,
      proacl::text, pg_get_userbyid(proowner) as owner
    from pg_proc where pronamespace=$1::regnamespace or (pronamespace='public'::regnamespace and starts_with(proname,$1||'_'))`,
    [app],
  );
  return { rows, functions: Object.fromEntries(functions.rows.map(({ id, ...f }) => [id, f])) };
}
const policies = async (db) =>
  (
    await db.query(
      "select policyname,cmd,roles::text,qual,with_check from pg_policies where schemaname='storage' order by 1",
    )
  ).rows;
const functionNames = async (db) =>
  (
    await db.query(
      "select proname from pg_proc where pronamespace='public'::regnamespace order by 1",
    )
  ).rows.map((r) => r.proname);

const api = (db, app) => ({
  catalog: async (id) => (await queryAs(db, id, `select public.${app}_catalog() as data`))[0].data,
  sync: async (id, learner = id, operation = null, changes = {}) =>
    (
      await queryAs(
        db,
        id,
        `select public.${app}_sync(learner=>$1,operation=>$2,changes=>$3::jsonb) as data`,
        [learner, operation, JSON.stringify(changes)],
      )
    )[0].data,
  finish: (id, round, results, learner = id) =>
    queryAs(
      db,
      id,
      `select public.${app}_finish(learner=>$1,session_id=>$2,game=>'listen',results=>$3::jsonb)`,
      [learner, round, JSON.stringify(results)],
    ),
});

async function live(t, contexts) {
  const data = await library(t);
  const { db, pack, x } = data;
  await db.exec(await sql('migrations/006_word_breaks'));
  if (contexts) {
    await db.exec(await sql('migrations/007_context_phrases'));
    await db.query('select lexirex.apply_context_phrases($1::jsonb)', [
      JSON.stringify([
        {
          id: x,
          spelling: pack.cards[0].spelling,
          gloss: pack.cards[0].gloss,
          contextPhrase: 'my ' + pack.cards[0].spelling,
        },
      ]),
    ]);
  }
  await db.exec(
    "update storage.buckets set file_size_limit=5000, allowed_mime_types='{image/webp}' where id='lexirex'",
  );
  data.files = [
    'catalog.json',
    'media/K/test',
    ...[owner, other].flatMap((id) => ['decks/' + id + '.json', 'examples/' + id + '.json']),
  ];
  for (const name of data.files)
    await db.query("insert into storage.objects values('lexirex',$1,'{\"size\":3}')", [name]);
  await api(db, 'lexirex').finish(owner, uuid(), [{ sense: x, correct: true }]);
  return data;
}
const copyObjects = (db) =>
  db.exec(
    "insert into storage.objects select 'talesaurus',name,metadata from storage.objects where bucket_id='lexirex'",
  );
const visible = async (db, id, bucket) =>
  (
    await queryAs(db, id, 'select name from storage.objects where bucket_id=$1 order by name', [
      bucket,
    ])
  ).map((r) => r.name);

for (const contexts of [true, false])
  test(
    '008 keeps rows, learner state, grants and both APIs ' +
      (contexts ? 'after' : 'without') +
      ' 007',
    async (t) => {
      const { db, files, x, y } = await live(t, contexts);
      const before = await state(db, 'lexirex');
      const oldPolicies = await policies(db);
      const [oldApi, newApi] = ['lexirex', 'talesaurus'].map((app) => api(db, app));
      const [deck, saved] = [await oldApi.catalog(owner), await oldApi.sync(owner)];
      assert.equal('contextPhrase' in deck.deck[0], contexts);
      await refuses(db, 'migrations/009_retire_lexirex', /Apply 008 first/);

      await run(db, 'migrations/008_talesaurus');
      const after = await state(db, 'talesaurus');
      assert.deepEqual(after, rename(before));
      assert.equal(after.rows['talesaurus.learner_word_progress'].data.length, 2);
      assert.equal(Object.keys(after.functions).length, contexts ? 9 : 8);
      for (const current of [oldApi, newApi]) {
        assert.deepEqual(await current.catalog(owner), deck);
        assert.deepEqual(await current.sync(owner), saved);
        assert.equal(await current.catalog(other), null);
        await assert.rejects(current.sync(other, owner), /Wrong account/);
        await assert.rejects(
          current.sync(other, other, uuid(), { cursor: { value: x } }),
          /Sense not in/,
        );
        await assert.rejects(
          current.finish(other, uuid(), [{ correct: true }], owner),
          /Wrong account/,
        );
        await assert.rejects(current.finish(other, uuid(), [{ correct: true }]), /Wrong account/);
        await assert.rejects(current.catalog(null), /permission denied/);
        await assert.rejects(current.sync(null, owner), /permission denied/);
        await assert.rejects(
          current.finish(null, uuid(), [{ correct: true }], owner),
          /permission denied/,
        );
      }
      await assert.rejects(newApi.sync(null, owner), { code: '42501' });
      await assert.rejects(oldApi.sync(other, owner), { code: '42501' });
      for (const id of [owner, null]) {
        await assert.rejects(
          queryAs(db, id, 'select * from talesaurus.learners'),
          /permission denied/,
        );
        await assert.rejects(
          queryAs(db, id, 'select * from public.talesaurus_progress'),
          /permission denied/,
        );
      }
      await assert.rejects(
        db.query('update public.talesaurus_progress set receipts=receipts'),
        /Retry progress sync/,
      );

      // Either name writes the same state. A retry under the other name is recognized.
      const operation = uuid();
      const edit = { cursor: { value: y, base: saved.fields.cursor.id } };
      const written = await oldApi.sync(owner, owner, operation, edit);
      assert.equal(written.fields.cursor.id, operation);
      assert.deepEqual(await newApi.sync(owner, owner, operation, edit), written);
      const round = uuid();
      await newApi.finish(owner, round, [{ sense: x, correct: true }]);
      await oldApi.finish(owner, round, [{ sense: x, correct: true }]);
      assert.equal(
        (await db.query('select count(*) n from talesaurus.practice_attempts')).rows[0].n,
        2,
      );

      const [oldBucket, newBucket] = (await db.query('select * from storage.buckets order by id'))
        .rows;
      assert.deepEqual(newBucket, { ...oldBucket, id: 'talesaurus', name: 'talesaurus' });
      assert.equal(newBucket.public, false);
      assert.deepEqual(await visible(db, owner, 'talesaurus'), []);
      await refuses(db, 'migrations/009_retire_lexirex', /Copy every stored object/);
      await copyObjects(db);
      await db.exec(
        "insert into storage.objects(bucket_id,name) values('talesaurus','private.json')",
      );
      for (const bucket of ['lexirex', 'talesaurus']) {
        assert.deepEqual(
          await visible(db, owner, bucket),
          files.filter((n) => !n.includes(other)).sort(),
        );
        assert.deepEqual(await visible(db, other, bucket), [
          'catalog.json',
          'examples/' + other + '.json',
        ]);
        assert.deepEqual(await visible(db, null, bucket), []);
      }
      const current = await policies(db);
      assert.equal(current.length, 8);
      assert.deepEqual(
        current.filter((p) => p.qual.includes("'lexirex'")).map((p) => p.policyname),
        oldPolicies.map((p) => p.policyname),
      );

      const applied = await state(db, 'talesaurus');
      await refuses(db, 'migrations/008_talesaurus', /may already be applied/);
      assert.deepEqual(await state(db, 'talesaurus'), applied);
      assert.deepEqual(await policies(db), current);
      if (!contexts) {
        // 007 as written needs the old names. The renamed text adds the phrases later.
        await db.exec(
          (await sql('migrations/007_context_phrases')).replaceAll('lexirex', 'talesaurus'),
        );
        assert.equal((await newApi.catalog(owner)).deck[0].contextPhrase, null);
        assert.deepEqual(await oldApi.catalog(owner), await newApi.catalog(owner));
        await assert.rejects(newApi.catalog(null), /permission denied/);
      }
    },
  );

test('008 aborts without a trace when learner state changes during the rename', async (t) => {
  const { db } = await live(t, true);
  const [before, access] = [await state(db, 'lexirex'), await policies(db)];
  const script = await sql('migrations/008_talesaurus');
  for (const damage of [
    'delete from talesaurus.learner_word_progress where known',
    'update talesaurus.learners set receipts=receipts[2:]',
    'update talesaurus.assets set bytes=bytes+1 where id=1',
    'grant select on talesaurus.learners to authenticated',
    'alter function public.talesaurus_sync(uuid,uuid,jsonb) security invoker',
    'alter table public.talesaurus_progress disable row level security',
  ]) {
    const changed = script.replace('-- Final check.', damage + ';\n-- Final check.');
    assert.notEqual(changed, script);
    await assert.rejects(db.exec('begin;' + changed + 'commit;'), /Abort the rename/);
    await db.exec('rollback');
  }
  assert.deepEqual(await state(db, 'lexirex'), before);
  assert.deepEqual(await policies(db), access);
  assert.equal((await db.query('select count(*) n from storage.buckets')).rows[0].n, 1);
});

test('the 008 rollback keeps later edits, before and after 009, and can be repeated', async (t) => {
  const { db, x } = await live(t, true);
  const before = await state(db, 'lexirex');
  const oldPolicies = await policies(db);
  const [oldApi, newApi] = ['lexirex', 'talesaurus'].map((app) => api(db, app));
  const objects = (bucket) =>
    db.query('select * from storage.objects where bucket_id=$1 order by name', [bucket]);
  await refuses(db, 'rollback_008', /Nothing to roll back/);
  for (const retired of [false, true]) {
    await run(db, 'migrations/008_talesaurus');
    if (!retired) await copyObjects(db);
    const key = 'known:' + x;
    const latest = (await newApi.sync(owner)).fields[key];
    const edited = await newApi.sync(owner, owner, uuid(), {
      [key]: { value: !latest.value, base: latest.id },
    });
    await newApi.finish(owner, uuid(), [{ sense: x, correct: true }]);
    const kept = await state(db, 'talesaurus');
    const stored = [await objects('lexirex'), await objects('talesaurus')];
    if (retired) {
      await run(db, 'migrations/009_retire_lexirex');
      assert.deepEqual(await state(db, 'talesaurus'), kept);
      assert.deepEqual([await objects('lexirex'), await objects('talesaurus')], stored);
      assert.deepEqual(await functionNames(db), parts.map((n) => 'talesaurus_' + n).sort());
      assert.ok((await policies(db)).every((p) => p.policyname.includes('Talesaurus')));
      assert.equal((await policies(db)).length, 4);
      assert.equal((await db.query('select count(*) n from storage.buckets')).rows[0].n, 2);
      assert.deepEqual(await visible(db, owner, 'lexirex'), []);
      assert.equal((await visible(db, owner, 'talesaurus')).length, 4);
      assert.deepEqual(await newApi.sync(owner), edited);
      await assert.rejects(oldApi.catalog(owner), /does not exist/);
      await refuses(db, 'migrations/009_retire_lexirex', /does not exist/);
    }
    await run(db, 'rollback_008');
    const restored = await state(db, 'lexirex');
    assert.deepEqual(rename(restored), kept);
    assert.deepEqual(restored.functions, before.functions);
    assert.deepEqual(await policies(db), oldPolicies);
    assert.deepEqual(await functionNames(db), parts.map((n) => 'lexirex_' + n).sort());
    assert.deepEqual(await oldApi.sync(owner), edited);
    assert.ok((await oldApi.catalog(owner)).deck.length);
    await assert.rejects(oldApi.catalog(null), /permission denied/);
    assert.equal((await visible(db, owner, 'lexirex')).length, 4);
    assert.deepEqual(await visible(db, owner, 'talesaurus'), []);
  }
  // The original relational rollback still works from here.
  const final = await oldApi.sync(owner);
  await run(db, 'rollback', 'migrations/001_progress');
  assert.deepEqual((await oldApi.sync(owner)).fields, final.fields);
});

test('a fresh project reaches the new names before any import', async (t) => {
  const db = await openPreview();
  t.onTestFinished(() => db.close());
  await db.exec(storage);
  for (const file of ['002_content', '003_private_decks', '004_library'])
    await db.exec(await sql('migrations/' + file));
  await run(db, 'migrations/005_cutover');
  await run(db, 'migrations/006_word_breaks', 'migrations/007_context_phrases');
  await run(db, 'migrations/008_talesaurus');
  assert.deepEqual((await api(db, 'talesaurus').sync(owner)).fields, {});
  assert.equal(await api(db, 'talesaurus').catalog(owner), null);
});

test('new words join after the last one, in any number', async (t) => {
  const { db, pack } = await live(t, true);
  await run(db, 'migrations/008_talesaurus');
  const cards = Array.from({ length: 37 }, (_, i) => ({
    id: 'new' + i + '.n.01',
    spelling: 'new' + i,
    ipa: 'test',
    gloss: 'test',
    alt: 'test',
    ordinal: i + 1,
  }));
  const assets = cards.flatMap(({ id }) =>
    ['src', 'voice'].map((slot) => ({ ...pack.assets.find((a) => a.slot === slot), sense_id: id })),
  );
  const size = pack.cards.length;
  await db.exec('begin;' + (await sql('append_words')));
  await db.query("select pg_temp.append_words('K',$1::jsonb,$2,0)", [
    JSON.stringify({ cards, assets }),
    size,
  ]);
  await db.exec('commit');
  const { deck } = await api(db, 'talesaurus').catalog(owner);
  assert.equal(deck.length, size + 37);
  assert.deepEqual(
    deck.slice(size).map((card) => card.word),
    cards.map((card) => card.spelling),
  );
  // The media Worker reads only the start of this answer to see that the account has a deck.
  const [{ start }] = await queryAs(
    db,
    owner,
    'select left(public.talesaurus_catalog()::text, 32) as start',
  );
  assert.match(start, /^\{"deck": \[\{/);
  await db.exec(await sql('append_words'));
  await assert.rejects(
    db.query("select pg_temp.append_words('K',$1::jsonb,$2,0)", [
      JSON.stringify({ cards: [], assets: [] }),
      size + 37,
    ]),
    /Unexpected deck size/,
  );
});
