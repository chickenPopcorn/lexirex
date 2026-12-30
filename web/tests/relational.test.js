import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPreview, previewIds, transact } from '../local-db.js';

const sql = (name) => readFile(new URL('../../supabase/' + name + '.sql', import.meta.url), 'utf8');
const uuid = () => crypto.randomUUID();
const [owner, other] = previewIds;
const queryAs = async (db, user, statement, values = []) =>
  db.transaction(async (tx) => {
    if (user) await tx.query("select set_config('app.learner',$1,true)", [user]);
    await tx.exec(user ? 'set local role authenticated' : 'set local role anon');
    return (await tx.query(statement, values)).rows;
  });

test('relational cutover keeps sync versions, privacy, completed rounds and rollback', async t => {
  const db = await openPreview();
  t.after(() => db.close());
  await db.exec(`
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean);
    create table storage.objects(bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage,auth to anon, authenticated;
    grant select on storage.objects to anon,authenticated;
  `);
  for (const file of ['002_content', '003_private_decks']) await db.exec(await sql('migrations/' + file));
  const snapshot = process.env.LEXIREX_REHEARSAL;
  const cards = ['cat.n.01','bat.n.01'].map((id,i) =>
    ({id, spelling:id.split('.')[0], ipa:'test', alt:'test', gloss:'test', ordinal:i+1}));
  const sha256 = 'a'.repeat(64);
  const pack = snapshot ? JSON.parse(await readFile(snapshot + '/metadata.json','utf8')) : {
    cards, assets:cards.flatMap(({id}) => ['src','voice','meaningVoice'].map(slot=>({
      sense_id:id, slot, sha256, bytes:1, path:'media/K/'+sha256+(slot==='src'?'.webp':'.mp3'),
      mime:slot==='src'?'image/webp':'audio/mpeg',
    }))),
  };
  const [x,y] = pack.cards.map(card=>card.id);
  const original = snapshot ? JSON.parse(await readFile(snapshot + '/progress.json','utf8'))[0] : {
    fields:{ grade:{value:'K',id:uuid()},cursor:{value:x,id:uuid()},
      ['known:'+x]:{value:false,id:uuid()},['known:'+y]:{value:true,id:uuid()} },receipts:[uuid()],
  };
  await db.query("insert into public.lexirex_progress values($1,$2::jsonb,$3::uuid[])",
    [owner,JSON.stringify(original.fields),original.receipts]);
  await db.exec(await sql('migrations/004_library'));
  await db.query('select lexirex.import_k($1,$2::jsonb)',[owner,JSON.stringify(pack)]);
  await db.exec('begin;'+await sql('migrations/005_cutover')+'commit;');
  const get = (id=owner) => transact(db,id,{learner:id});
  const write = (changes,operation=uuid(),id=owner) => transact(db,id,{learner:id,operation,changes});
  assert.deepEqual((await get()).fields,original.fields);
  assert.deepEqual((await get(other)).fields,{});
  await assert.rejects(transact(db,other,{learner:owner}),/Wrong account/);
  await assert.rejects(queryAs(db,other,'select * from lexirex.learners'),/permission denied/);
  await assert.rejects(queryAs(db,null,'select public.lexirex_catalog()'),/permission denied/);
  const catalog = async id => (await queryAs(db,id,'select public.lexirex_catalog() as data'))[0].data;
  assert.equal(await catalog(other),null);
  await db.exec(await sql('migrations/006_word_breaks'));
  const apply = rows => db.query('select lexirex.apply_word_breaks($1::jsonb)', [JSON.stringify(rows)]);
  const row = {id:x, spelling:pack.cards[0].spelling};
  const printed = row.spelling.slice(0, 1) + '·' + row.spelling.slice(1);
  await assert.rejects(apply([{...row, wordBreaks:'wrong'}]),/check constraint/);
  await assert.rejects(apply([{...row, wordBreaks:printed},{...row, wordBreaks:printed}]),/duplicate/);
  await assert.rejects(queryAs(db,owner,"select lexirex.apply_word_breaks('[]')"),/permission denied/);
  await apply([{...row, wordBreaks:printed}]);
  await db.exec(await sql('migrations/007_context_phrases'));
  const contexts = rows => db.query('select lexirex.apply_context_phrases($1::jsonb)', [JSON.stringify(rows)]);
  const phrase = { ...row, gloss:pack.cards[0].gloss, contextPhrase:'my ' + row.spelling };
  await assert.rejects(contexts([{...phrase, gloss:'different sense'}]), /mismatched/);
  await assert.rejects(contexts([{...phrase, contextPhrase:row.spelling + 's only'}]), /check constraint/);
  await assert.rejects(contexts([{...phrase, contextPhrase:row.spelling + ' ' + row.spelling}]), /check constraint/);
  await assert.rejects(contexts([phrase,phrase]), /duplicate/);
  await assert.rejects(queryAs(db,owner,"select lexirex.apply_context_phrases('[]')"), /permission denied/);
  await contexts([phrase, {id:y}]);
  assert.equal(await catalog(other),null);
  const result = await catalog(owner);
  assert.equal(result.deck[0].contextPhrase,phrase.contextPhrase);
  assert.equal(result.deck[1].contextPhrase,null);
  assert.equal(result.deck[0].wordBreaks,printed);
  assert.equal(result.deck[0].word,row.spelling);
  assert.equal(result.deck[1].wordBreaks,null);
  assert.deepEqual(result.deck.map(c=>c.id),pack.cards.map(c=>c.id));
  for (const a of pack.assets) assert.equal(
    a.sense_id ? result.deck.find(c=>c.id===a.sense_id)[a.slot] : result.extras[a.slot], a.path,
  );
  await db.exec("insert into storage.objects values('lexirex','media/K/test')");
  const media = 'select * from storage.objects';
  assert.equal((await queryAs(db,owner,media)).length,1);
  assert.equal((await queryAs(db,other,media)).length,0);
  assert.equal((await queryAs(db,null,media)).length,0);
  await assert.rejects(write({cursor:{value:x}},uuid(),other),/Sense not in/);
  await assert.rejects(write({cursor:{value:'unknown'}}),/Sense not in/);
  const key='known:'+x, old=original.fields[key];
  const change={ [key]:{value:!old?.value,base:old?.id}, cursor:{value:y,base:original.fields.cursor.id} };
  assert.deepEqual((await write(change,original.receipts[0])).fields,original.fields);
  const operation=uuid();
  const saved=await write(change,operation);
  assert.equal(saved.fields[key].id,operation);
  assert.deepEqual(await write(change,operation),saved);
  const stale=await write({[key]:{value:!!old?.value},cursor:{value:x}});
  assert.deepEqual(stale.conflicts,{[key]:!!old?.value});
  assert.equal(stale.fields.cursor.value,y);
  const round=uuid();
  const finish=(id,answers)=>queryAs(db,id,"select public.lexirex_finish($1,$2,'listen',$3::jsonb)",
    [id,round,JSON.stringify(answers)]);
  const answers=[{sense:x,correct:false},{sense:x,correct:true}];
  await assert.rejects(finish(other,answers),/Wrong account/);
  await assert.rejects(finish(owner,answers.slice(0,1)),/Invalid practice/);
  await assert.rejects(finish(owner,[{correct:true,guess:'hidden'}]),/Invalid practice/);
  await finish(owner,answers);
  await finish(owner,answers);
  assert.equal((await db.query('select count(*) n from lexirex.practice_attempts')).rows[0].n,2);
  assert.deepEqual((await get()).fields,saved.fields);
  await db.exec('begin;'+await sql('rollback')+await sql('migrations/001_progress')+'commit;');
  assert.deepEqual((await get()).fields,saved.fields);
  assert.equal(await catalog(owner),null);
});
