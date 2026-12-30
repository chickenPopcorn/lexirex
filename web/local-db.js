// Local preview only. Run the original sync contract against embedded Postgres. The migration test starts here.
// Migration 001 keeps the names it was applied with, so this file calls lexirex_sync.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

export const previewIds = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
];

export async function openPreview(path) {
  const db = new PGlite(path);
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users(id uuid primary key);
    create or replace function auth.uid() returns uuid language sql as
      'select current_setting(''app.learner'',true)::uuid';
    do $$ begin
      if not exists (select from pg_roles where rolname='authenticated') then create role authenticated; end if;
      if not exists (select from pg_roles where rolname='anon') then create role anon; end if;
    end $$;
    insert into auth.users values ('${previewIds[0]}'), ('${previewIds[1]}') on conflict do nothing;
  `);
  await db.exec(
    await readFile(new URL('../supabase/migrations/001_progress.sql', import.meta.url), 'utf8'),
  );
  return db;
}

export function transact(db, subject, { learner, operation = null, changes = {} }) {
  return db.transaction(async (t) => {
    await t.query("select set_config('app.learner',$1,true)", [subject]);
    await t.exec('set local role authenticated');
    const { rows } = await t.query('select public.lexirex_sync($1,$2,$3::jsonb) as result', [
      learner,
      operation,
      JSON.stringify(changes),
    ]);
    return rows[0].result;
  });
}
