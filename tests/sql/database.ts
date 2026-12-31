/** The real SQL, run in embedded Postgres. Migration 001 keeps the names it was applied with. */
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import type { SyncReply, SyncRequest } from '../../src/progress';
import type { Game, Result } from '../../src/practice';

export const sql = (name: string) =>
  readFile(new URL(`../../supabase/${name}.sql`, import.meta.url), 'utf8');
const uuid = () => crypto.randomUUID();

export const previewIds = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
] as const;

export async function openPreview(): Promise<PGlite> {
  const db = new PGlite();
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
  await db.exec(await sql('migrations/001_progress'));
  return db;
}

export function transact(
  db: PGlite,
  subject: string,
  { learner, operation, changes = {} }: SyncRequest,
): Promise<SyncReply> {
  return db.transaction(async (t) => {
    await t.query("select set_config('app.learner',$1,true)", [subject]);
    await t.exec('set local role authenticated');
    const { rows } = await t.query<{ result: SyncReply }>(
      'select public.lexirex_sync($1,$2,$3::jsonb) as result',
      [learner, operation ?? null, JSON.stringify(changes)],
    );
    if (!rows[0]) throw Error('No reply');
    return rows[0].result;
  });
}

// Stand in for Supabase, which also grants new public functions to every client role.
export const storage = `
  create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[], avif_autodetection boolean default false);
  create table storage.objects(bucket_id text, name text, metadata jsonb);
  alter table storage.objects enable row level security;
  grant usage on schema storage,auth to anon, authenticated;
  grant select on storage.objects to anon,authenticated;
  alter default privileges in schema public grant execute on functions to anon,authenticated;
`;

export const run = async (db: PGlite, ...names: string[]) => {
  let script = '';
  for (const name of names) script += await sql(name);
  await db.exec('begin;' + script + 'commit;');
};

export const [owner, other] = previewIds;
export const [x, y, z] = ['cat.n.01', 'bat.n.01', 'hat.n.01'] as const;
export const daily = 'migrations/010_daily_practice';

/** The live project after 008. The owner has a deck, saved words and two old rounds. */
export async function live(
  onEnd: (close: () => Promise<void>) => void,
  { contexts = true, retired = false, applied = true } = {},
): Promise<PGlite> {
  const db = await openPreview();
  onEnd(() => db.close());
  await db.exec(storage);
  for (const file of ['002_content', '003_private_decks', '004_library'])
    await db.exec(await sql('migrations/' + file));
  const sha256 = 'a'.repeat(64);
  const cards = [x, y, z].map((id, i) => ({
    id,
    spelling: id.split('.')[0],
    ipa: 'test',
    alt: 'test',
    gloss: 'test',
    ordinal: i + 1,
  }));
  const assets = cards.flatMap(({ id }) =>
    ['src', 'voice', 'meaningVoice'].map((slot) => ({
      sense_id: id,
      slot,
      sha256,
      bytes: 1,
      path: 'media/K/' + sha256 + (slot === 'src' ? '.webp' : '.mp3'),
      mime: slot === 'src' ? 'image/webp' : 'audio/mpeg',
    })),
  );
  await db.query('select lexirex.import_k($1,$2::jsonb)', [
    owner,
    JSON.stringify({ cards, assets }),
  ]);
  const saved = {
    grade: { value: 'K', id: uuid() },
    cursor: { value: x, id: uuid() },
    ['known:' + x]: { value: false, id: uuid() },
    ['known:' + y]: { value: true, id: uuid() },
  };
  await db.query('insert into public.lexirex_progress values($1,$2::jsonb,$3::uuid[])', [
    owner,
    JSON.stringify(saved),
    [uuid()],
  ]);
  await run(db, 'migrations/005_cutover');
  await db.exec(await sql('migrations/006_word_breaks'));
  if (contexts) await db.exec(await sql('migrations/007_context_phrases'));
  await run(db, 'migrations/008_talesaurus');
  if (retired) await run(db, 'migrations/009_retire_lexirex');
  for (const time of ['2026-01-01 23:30+00', '2026-01-02 00:30+00'])
    await db.query(
      `with s as (insert into talesaurus.practice_sessions values($1,$2,'match',$3) returning account,id)
       insert into talesaurus.practice_attempts select account,id,1,$4,true from s`,
      [owner, uuid(), time, x],
    );
  if (applied) await run(db, daily);
  return db;
}

export const queryAs = async <T = Record<string, unknown>>(
  db: PGlite,
  user: string | null,
  statement: string,
  values: unknown[] = [],
): Promise<T[]> =>
  db.transaction(async (tx) => {
    if (user) await tx.query("select set_config('app.learner',$1,true)", [user]);
    await tx.exec(user ? 'set local role authenticated' : 'set local role anon');
    return (await tx.query<T>(statement, values)).rows;
  });

export const practice = async (db: PGlite, id: string = owner, learner = id) =>
  (
    await queryAs<{ data: Record<string, [string, boolean, boolean][]> }>(
      db,
      id,
      'select public.talesaurus_practice(learner=>$1) as data',
      [learner],
    )
  )[0]?.data;

/** Without a day this sends the four arguments an older client sends. */
export const finish = (
  db: PGlite,
  results: Result[],
  options: {
    game?: Game;
    day?: string | null;
    id?: string;
    learner?: string;
    round?: string;
    app?: string;
  } = {},
) => {
  const { game = 'listen', day, id = owner, round = uuid(), app = 'talesaurus' } = options;
  const { learner = id } = options;
  return queryAs(
    db,
    id,
    `select public.${app}_finish(learner=>$1,session_id=>$2,game=>$3,results=>$4::jsonb${
      day === undefined ? '' : ',day=>$5::date'
    })`,
    [learner, round, game, JSON.stringify(results), ...(day === undefined ? [] : [day])],
  );
};
