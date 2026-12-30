-- Undo 008, before or after 009. BEGIN before this script and COMMIT after the checks in MIGRATION.md.
-- Redeploy the old client first. Later edits stay, because the same tables are renamed back.
-- Leaves the talesaurus bucket and its objects, closed to every client.
set local lock_timeout='5s';
do $$
begin
  if to_regnamespace('talesaurus') is null or to_regnamespace('lexirex') is not null then
    raise exception 'Expected only the talesaurus schema. Nothing to roll back.';
  end if;
end $$;
lock table talesaurus.practice_sessions, talesaurus.practice_attempts, talesaurus.learners,
  talesaurus.learner_word_progress, public.talesaurus_progress in access exclusive mode;
lock table talesaurus.grades, talesaurus.words, talesaurus.word_senses, talesaurus.grade_words,
  talesaurus.deck_access, talesaurus.assets, talesaurus.book_examples in share mode;

-- Rows, learner documents, owners, grants, row security, triggers and function bodies.
-- Only the app name may differ between the two calls.
create or replace function pg_temp.fingerprint(app text) returns jsonb
language plpgsql set search_path='' as $$
declare
  t record;
  part jsonb;
  result jsonb;
begin
  select jsonb_build_object('schema',jsonb_build_array(nspowner,nspacl::text)) into strict result
    from pg_namespace where nspname=app;
  for t in select c.oid::regclass as id, replace(c.relname,app||'_','') as name,
      jsonb_build_array(c.relowner,c.relacl::text,c.relrowsecurity,c.relforcerowsecurity,
        (select count(*) from pg_trigger where tgrelid=c.oid and not tgisinternal and tgenabled='O')) as settings
    from pg_class c where c.relkind='r'
      and (c.relnamespace=app::regnamespace or c.oid=to_regclass('public.'||app||'_progress'))
  loop
    execute format($q$select jsonb_build_array(count(*),md5(string_agg(r,E'\n' order by r)))
      from (select x::text as r from %s x) q$q$,t.id) into part;
    result:=result||jsonb_build_object('table '||t.name,part||t.settings);
  end loop;
  execute format('select jsonb_object_agg(account,jsonb_build_array(%1$I.snapshot(account),receipts))
    from %1$I.learners',app) into part;
  return result||jsonb_build_object('learners',md5(part::text),'functions',(
    select jsonb_object_agg(replace(proname,app||'_',''),jsonb_build_array(proowner,proacl::text,
      prosecdef,provolatile,proconfig::text,pg_get_function_arguments(oid),
      pg_get_function_result(oid),md5(replace(prosrc,app,'app'))))
    from pg_proc where pronamespace=app::regnamespace
      or (pronamespace='public'::regnamespace and starts_with(proname,app||'_'))));
end $$;
do $$ begin perform set_config('talesaurus.before',pg_temp.fingerprint('talesaurus')::text,true); end $$;

drop function if exists public.lexirex_catalog();
drop function if exists public.lexirex_sync(uuid,uuid,jsonb);
drop function if exists public.lexirex_finish(uuid,uuid,text,jsonb);
alter schema talesaurus rename to lexirex;
alter table public.talesaurus_progress rename to lexirex_progress;
alter function public.talesaurus_catalog() rename to lexirex_catalog;
alter function public.talesaurus_sync(uuid,uuid,jsonb) rename to lexirex_sync;
alter function public.talesaurus_finish(uuid,uuid,text,jsonb) rename to lexirex_finish;
do $$
declare item record;
begin
  for item in select conname from pg_constraint
    where conrelid='public.lexirex_progress'::regclass and starts_with(conname,'talesaurus_')
  loop
    execute format('alter table public.lexirex_progress rename constraint %I to %I',
      item.conname,replace(item.conname,'talesaurus_','lexirex_'));
  end loop;
  for item in select pg_get_functiondef(oid) as definition from pg_proc
    where pronamespace in ('lexirex'::regnamespace,'public'::regnamespace) and prosrc like '%talesaurus%'
  loop
    execute replace(item.definition,'talesaurus','lexirex');
  end loop;
end $$;

drop policy if exists "Read released Talesaurus catalog" on storage.objects;
drop policy if exists "Read own permitted Talesaurus example pack" on storage.objects;
drop policy if exists "Read own private Talesaurus deck" on storage.objects;
drop policy if exists "Read assigned Talesaurus K media" on storage.objects;
-- 009 may have removed the old bucket's policies. Restore them exactly as 002 to 004 left them.
drop policy if exists "Read released LexiRex catalog" on storage.objects;
drop policy if exists "Read own permitted example pack" on storage.objects;
drop policy if exists "Read own private LexiRex deck" on storage.objects;
drop policy if exists "Read assigned K media" on storage.objects;
create policy "Read released LexiRex catalog" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name='catalog.json');
create policy "Read own permitted example pack" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name=('examples/'||(select auth.uid())::text||'.json'));
create policy "Read own private LexiRex deck" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name='decks/'||(select auth.uid())::text||'.json'
       and (select lexirex.can_read_k()));
create policy "Read assigned K media" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name like 'media/K/%' and (select lexirex.can_read_k()));

-- Final check. Any difference aborts the whole transaction.
do $$
begin
  if pg_temp.fingerprint('lexirex') is distinct from current_setting('talesaurus.before')::jsonb then
    raise exception 'Rows, learner state, grants or functions changed. Abort the rollback.';
  end if;
end $$;
notify pgrst,'reload schema';
