-- Run in one transaction, after the private deck import. Preserve the old wire protocol.
set local lock_timeout='5s';
lock table public.lexirex_progress in access exclusive mode;
insert into lexirex.learners(account,grade,grade_version,cursor_id,cursor_version,receipts)
select account,fields#>>'{grade,value}',(fields#>>'{grade,id}')::uuid,
       fields#>>'{cursor,value}',(fields#>>'{cursor,id}')::uuid,receipts
from public.lexirex_progress;
insert into lexirex.learner_word_progress(account,sense_id,known,version)
select account,substr(k,7),(v->>'value')::boolean,(v->>'id')::uuid
from public.lexirex_progress cross join lateral jsonb_each(fields) e(k,v)
where left(k,6)='known:';

create function lexirex.snapshot(owner_id uuid) returns jsonb language sql stable
set search_path='' as $$
  select (case when grade is null then '{}'::jsonb else
    jsonb_build_object('grade',jsonb_build_object('value',grade,'id',grade_version)) end)
    || (case when cursor_id is null then '{}'::jsonb else
    jsonb_build_object('cursor',jsonb_build_object('value',cursor_id,'id',cursor_version)) end)
    || coalesce((select jsonb_object_agg('known:'||sense_id,jsonb_build_object('value',known,'id',version))
      from lexirex.learner_word_progress where account=owner_id),'{}'::jsonb)
  from lexirex.learners where account=owner_id
$$;
revoke all on function lexirex.snapshot(uuid) from public,anon,authenticated;
do $$
begin
  if exists (select from public.lexirex_progress p left join lexirex.learners l using(account)
    where p.fields is distinct from lexirex.snapshot(p.account)
       or p.receipts is distinct from l.receipts)
  then raise exception 'Progress mismatch. Abort cutover.'; end if;
end $$;

-- Reject an old function invocation queued behind the lock. The client can retry.
create function lexirex.frozen() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Retry progress sync after cutover'; end $$;
create trigger frozen before insert or update on public.lexirex_progress
for each statement execute function lexirex.frozen();

create or replace function public.lexirex_sync(
  learner uuid, operation uuid default null, changes jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  row_state lexirex.learners%rowtype;
  conflicts jsonb := '{}';
  field text;
  edit jsonb;
  sid text;
  prev_id uuid;
  prev_value jsonb;
begin
  if owner_id is null or learner is distinct from owner_id then
    raise exception 'Wrong account' using errcode='42501';
  end if;
  insert into lexirex.learners(account) values(owner_id) on conflict do nothing;
  select * into row_state from lexirex.learners where account=owner_id for update;
  if operation is null or operation=any(row_state.receipts) then
    return jsonb_build_object('fields',lexirex.snapshot(owner_id),'conflicts',conflicts);
  end if;
  if jsonb_typeof(changes) is distinct from 'object' or octet_length(changes::text)>65536 then
    raise exception 'Invalid change set';
  end if;
  for field,edit in select * from jsonb_each(changes) loop
    if field='grade' and edit->'value'='"K"'::jsonb then
      prev_id:=row_state.grade_version;
      prev_value:=to_jsonb(row_state.grade);
    else
      if field='cursor' and jsonb_typeof(edit->'value')='string' then
        sid:=edit->>'value';
      elsif left(field,6)='known:' and jsonb_typeof(edit->'value')='boolean' then
        sid:=substr(field,7);
      else
        raise exception 'Invalid learner field';
      end if;
      if not lexirex.can_read_k() or not exists(
        select from lexirex.grade_words where grade='K' and sense_id=sid
      ) then raise exception 'Sense not in this deck' using errcode='42501'; end if;
      if field='cursor' then
        prev_id:=row_state.cursor_version;
        prev_value:=to_jsonb(row_state.cursor_id);
      else
        select version,to_jsonb(known) into prev_id,prev_value
        from lexirex.learner_word_progress where account=owner_id and sense_id=sid;
      end if;
    end if;
    if prev_id::text is distinct from edit->>'base' then
      if field='cursor' or prev_value=edit->'value' then continue; end if;
      conflicts:=conflicts||jsonb_build_object(field,edit->'value');
      continue;
    end if;
    if field='grade' then
      update lexirex.learners set grade='K',grade_version=operation where account=owner_id;
    elsif field='cursor' then
      update lexirex.learners set cursor_id=sid,cursor_version=operation where account=owner_id;
    else
      insert into lexirex.learner_word_progress(account,sense_id,known,version)
      values(owner_id,sid,(edit->>'value')::boolean,operation)
      on conflict(account,sense_id) do update set known=excluded.known, version=excluded.version;
    end if;
  end loop;
  if conflicts='{}'::jsonb then
    update lexirex.learners set receipts=array_prepend(operation,receipts[1:255]) where account=owner_id;
  end if;
  return jsonb_build_object('fields',lexirex.snapshot(owner_id),'conflicts',conflicts);
end $$;
revoke all on function public.lexirex_sync(uuid,uuid,jsonb) from public,anon;
grant execute on function public.lexirex_sync(uuid,uuid,jsonb) to authenticated;

-- A completion is a single atomic, idempotent insert. Never record unfinished rounds.
create function public.lexirex_finish(learner uuid, session_id uuid, game text, results jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or owner_id is distinct from learner or not lexirex.can_read_k() then
    raise exception 'Wrong account' using errcode='42501';
  end if;
  if jsonb_typeof(results) is distinct from 'array'
     or jsonb_array_length(results) not between 1 and 1000
     or results->-1->'correct' is distinct from 'true'::jsonb
     or exists(select from jsonb_array_elements(results) r
        where jsonb_typeof(r->'correct') is distinct from 'boolean'
        or (r-'sense'-'correct') <> '{}'::jsonb
        or (r->>'sense' is not null and not exists(
          select from lexirex.grade_words where grade='K' and sense_id=r->>'sense')))
  then raise exception 'Invalid practice results'; end if;
  insert into lexirex.practice_sessions(account,id,activity) values(owner_id,session_id,game)
    on conflict do nothing;
  if not found then return; end if;
  insert into lexirex.practice_attempts(account,session_id,ordinal,sense_id,correct)
    select owner_id,session_id,n,r->>'sense',(r->>'correct')::boolean
    from jsonb_array_elements(results) with ordinality e(r,n);
end $$;
revoke all on function public.lexirex_finish(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.lexirex_finish(uuid,uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
