-- Rename the live schema, table, functions and bucket. Run in one transaction. See ../MIGRATION.md.
-- Correct with or without 007, because each function is rewritten from its live definition.
set local lock_timeout='5s';
do $$
begin
  if to_regnamespace('lexirex') is null or to_regnamespace('talesaurus') is not null then
    raise exception 'Expected only the lexirex schema. 008 may already be applied.';
  end if;
  if not exists(select from storage.buckets where id='lexirex' and not public) then
    raise exception 'Expected the private lexirex bucket';
  end if;
end $$;
-- Finish requests in progress. One queued behind these locks fails, and the client retries it.
lock table lexirex.practice_sessions, lexirex.practice_attempts, lexirex.learners,
  lexirex.learner_word_progress, public.lexirex_progress in access exclusive mode;
lock table lexirex.grades, lexirex.words, lexirex.word_senses, lexirex.grade_words,
  lexirex.deck_access, lexirex.assets, lexirex.book_examples in share mode;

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
do $$ begin perform set_config('talesaurus.before',pg_temp.fingerprint('lexirex')::text,true); end $$;

alter schema lexirex rename to talesaurus;
alter table public.lexirex_progress rename to talesaurus_progress;
alter function public.lexirex_catalog() rename to talesaurus_catalog;
alter function public.lexirex_sync(uuid,uuid,jsonb) rename to talesaurus_sync;
alter function public.lexirex_finish(uuid,uuid,text,jsonb) rename to talesaurus_finish;
do $$
declare item record;
begin
  for item in select conname from pg_constraint
    where conrelid='public.talesaurus_progress'::regclass and starts_with(conname,'lexirex_')
  loop
    execute format('alter table public.talesaurus_progress rename constraint %I to %I',
      item.conname,replace(item.conname,'lexirex_','talesaurus_'));
  end loop;
  -- A stored body is plain text, so the renames above do not reach it.
  -- CREATE OR REPLACE keeps the owner and grants. The definition carries every other setting.
  for item in select pg_get_functiondef(oid) as definition from pg_proc
    where pronamespace in ('talesaurus'::regnamespace,'public'::regnamespace) and prosrc like '%lexirex%'
  loop
    execute replace(item.definition,'lexirex','talesaurus');
  end loop;
end $$;

-- Keep the deployed client and Worker running until 009. These run as the caller and add no rights.
create function public.lexirex_catalog() returns jsonb language sql stable set search_path='' as $$
  select public.talesaurus_catalog()
$$;
create function public.lexirex_sync(learner uuid, operation uuid default null, changes jsonb default '{}')
returns jsonb language sql set search_path='' as $$
  select public.talesaurus_sync(learner,operation,changes)
$$;
create function public.lexirex_finish(learner uuid, session_id uuid, game text, results jsonb)
returns void language sql set search_path='' as $$
  select public.talesaurus_finish(learner,session_id,game,results)
$$;
revoke all on function public.lexirex_catalog(), public.lexirex_sync(uuid,uuid,jsonb),
  public.lexirex_finish(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.lexirex_catalog(), public.lexirex_sync(uuid,uuid,jsonb),
  public.lexirex_finish(uuid,uuid,text,jsonb) to authenticated;

-- A second private bucket. The old bucket, its objects and its four policies stay for rollback.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types,avif_autodetection)
select 'talesaurus','talesaurus',false,file_size_limit,allowed_mime_types,avif_autodetection
from storage.buckets where id='lexirex'
on conflict(id) do update set public=false, file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types, avif_autodetection=excluded.avif_autodetection;
create policy "Read released Talesaurus catalog" on storage.objects for select to authenticated
using (bucket_id='talesaurus' and name='catalog.json');
create policy "Read own permitted Talesaurus example pack" on storage.objects for select to authenticated
using (bucket_id='talesaurus' and name=('examples/'||(select auth.uid())::text||'.json'));
create policy "Read own private Talesaurus deck" on storage.objects for select to authenticated
using (bucket_id='talesaurus' and name='decks/'||(select auth.uid())::text||'.json'
       and (select talesaurus.can_read_k()));
create policy "Read assigned Talesaurus K media" on storage.objects for select to authenticated
using (bucket_id='talesaurus' and name like 'media/K/%' and (select talesaurus.can_read_k()));

-- Final check. Any difference aborts the whole transaction.
do $$
begin
  if pg_temp.fingerprint('talesaurus') is distinct from current_setting('talesaurus.before')::jsonb then
    raise exception 'Rows, learner state, grants or functions changed. Abort the rename.';
  end if;
end $$;
notify pgrst,'reload schema';
