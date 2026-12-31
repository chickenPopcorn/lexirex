import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openPreview, previewIds } from './database';

test('private deck requires its account, grants no writes and leaves released data shared', async (t) => {
  const db = await openPreview();
  t.onTestFinished(() => db.close());
  const [owner, other] = previewIds;
  const deck = 'decks/' + owner + '.json';
  await db.exec(`
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean);
    create table storage.objects(bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage, auth to anon, authenticated;
    grant select, insert on storage.objects to anon, authenticated;
    insert into storage.objects values
      ('lexirex','catalog.json'), ('lexirex','${deck}'),
      ('other','${deck}'), ('lexirex','decks/${owner}.json.bak');
  `);
  for (const file of ['002_content.sql', '003_private_decks.sql']) {
    await db.exec(
      await readFile(new URL('../../supabase/migrations/' + file, import.meta.url), 'utf8'),
    );
  }
  const access = (id, query = 'select name from storage.objects order by name') =>
    db.transaction(async (tx) => {
      if (id) await tx.query("select set_config('app.learner',$1,true)", [id]);
      await tx.exec(id ? 'set local role authenticated' : 'set local role anon');
      return (await tx.query(query)).rows.map((row) => row.name);
    });
  assert.deepEqual(await access(owner), ['catalog.json', deck]);
  assert.deepEqual(await access(other), ['catalog.json']);
  assert.deepEqual(await access(null), []);
  await assert.rejects(
    access(owner, `insert into storage.objects values ('lexirex','${deck}')`),
    /row-level security/,
  );
});
