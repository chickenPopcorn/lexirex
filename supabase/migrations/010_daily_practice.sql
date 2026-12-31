-- Save the day of each finished round and the daily practice size. Run in one transaction after 008,
-- with or without 007 and 009. Old clients keep working. See ../MIGRATION.md.
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.talesaurus_practice(uuid)') is not null then
    raise exception '010 is already applied';
  end if;
  if to_regprocedure('public.talesaurus_finish(uuid,uuid,text,jsonb)') is null then
    raise exception 'Apply 008 first';
  end if;
end $$;
-- Finish requests in progress. One queued behind these locks may fail, and the client retries it.
lock table talesaurus.practice_sessions, talesaurus.learners in access exclusive mode;

-- The server date is always UTC. Older rounds have only their upload time to go by.
alter table talesaurus.practice_sessions add column day date;
update talesaurus.practice_sessions set day=(completed_at at time zone 'utc')::date;
alter table talesaurus.practice_sessions alter column day set not null;
alter table talesaurus.learners
  add column practice smallint check (practice in (5,10,15)),
  add column practice_version uuid,
  add check ((practice is null)=(practice_version is null));

create or replace function talesaurus.snapshot(owner_id uuid) returns jsonb language sql stable
set search_path='' as $$
  select (case when grade is null then '{}'::jsonb else
    jsonb_build_object('grade',jsonb_build_object('value',grade,'id',grade_version)) end)
    || (case when cursor_id is null then '{}'::jsonb else
    jsonb_build_object('cursor',jsonb_build_object('value',cursor_id,'id',cursor_version)) end)
    || (case when practice is null then '{}'::jsonb else
    jsonb_build_object('practice',jsonb_build_object('value',practice,'id',practice_version)) end)
    || coalesce((select jsonb_object_agg('known:'||sense_id,jsonb_build_object('value',known,'id',version))
      from talesaurus.learner_word_progress where account=owner_id),'{}'::jsonb)
  from talesaurus.learners where account=owner_id
$$;

-- As before, plus the practice field. It follows the same version rules as grade.
create or replace function public.talesaurus_sync(
  learner uuid, operation uuid default null, changes jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  row_state talesaurus.learners%rowtype;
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
  insert into talesaurus.learners(account) values(owner_id) on conflict do nothing;
  select * into row_state from talesaurus.learners where account=owner_id for update;
  if operation is null or operation=any(row_state.receipts) then
    return jsonb_build_object('fields',talesaurus.snapshot(owner_id),'conflicts',conflicts);
  end if;
  if jsonb_typeof(changes) is distinct from 'object' or octet_length(changes::text)>65536 then
    raise exception 'Invalid change set';
  end if;
  for field,edit in select * from jsonb_each(changes) loop
    if field='grade' and edit->'value'='"K"'::jsonb then
      prev_id:=row_state.grade_version;
      prev_value:=to_jsonb(row_state.grade);
    elsif field='practice' and edit->'value' in ('5'::jsonb,'10'::jsonb,'15'::jsonb) then
      prev_id:=row_state.practice_version;
      prev_value:=to_jsonb(row_state.practice);
    else
      if field='cursor' and jsonb_typeof(edit->'value')='string' then
        sid:=edit->>'value';
      elsif left(field,6)='known:' and jsonb_typeof(edit->'value')='boolean' then
        sid:=substr(field,7);
      else
        raise exception 'Invalid learner field';
      end if;
      if not talesaurus.can_read_k() or not exists(
        select from talesaurus.grade_words where grade='K' and sense_id=sid
      ) then raise exception 'Sense not in this deck' using errcode='42501'; end if;
      if field='cursor' then
        prev_id:=row_state.cursor_version;
        prev_value:=to_jsonb(row_state.cursor_id);
      else
        select version,to_jsonb(known) into prev_id,prev_value
        from talesaurus.learner_word_progress where account=owner_id and sense_id=sid;
      end if;
    end if;
    if prev_id::text is distinct from edit->>'base' then
      if field='cursor' or prev_value=edit->'value' then continue; end if;
      conflicts:=conflicts||jsonb_build_object(field,edit->'value');
      continue;
    end if;
    if field='grade' then
      update talesaurus.learners set grade='K',grade_version=operation where account=owner_id;
    elsif field='practice' then
      update talesaurus.learners set practice=(edit->'value')::smallint,practice_version=operation
        where account=owner_id;
    elsif field='cursor' then
      update talesaurus.learners set cursor_id=sid,cursor_version=operation where account=owner_id;
    else
      insert into talesaurus.learner_word_progress(account,sense_id,known,version)
      values(owner_id,sid,(edit->>'value')::boolean,operation)
      on conflict(account,sense_id) do update set known=excluded.known, version=excluded.version;
    end if;
  end loop;
  if conflicts='{}'::jsonb then
    update talesaurus.learners set receipts=array_prepend(operation,receipts[1:255]) where account=owner_id;
  end if;
  return jsonb_build_object('fields',talesaurus.snapshot(owner_id),'conflicts',conflicts);
end $$;

-- Replace the old signature. Two versions would make a call with the four old arguments ambiguous.
drop function public.talesaurus_finish(uuid,uuid,text,jsonb);
create function public.talesaurus_finish(learner uuid, session_id uuid, game text, results jsonb,
  day date default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
begin
  if owner_id is null or owner_id is distinct from learner or not talesaurus.can_read_k() then
    raise exception 'Wrong account' using errcode='42501';
  end if;
  if jsonb_typeof(results) is distinct from 'array'
     or jsonb_array_length(results) not between 1 and 1000
     or results->-1->'correct' is distinct from 'true'::jsonb
     or exists(select from jsonb_array_elements(results) r
        where jsonb_typeof(r->'correct') is distinct from 'boolean'
        or (r-'sense'-'correct') <> '{}'::jsonb
        or (r->>'sense' is not null and not exists(
          select from talesaurus.grade_words where grade='K' and sense_id=r->>'sense')))
  then raise exception 'Invalid practice results'; end if;
  insert into talesaurus.practice_sessions(account,id,activity,day)
    values(owner_id,session_id,game,coalesce(day,today)) on conflict do nothing;
  if not found then return; end if;
  -- Checked after the repeat above, so a round that is already saved never fails for its age.
  if day not between today-60 and today+1 then
    raise exception 'Invalid practice day' using errcode='22008';
  end if;
  insert into talesaurus.practice_attempts(account,session_id,ordinal,sense_id,correct)
    select owner_id,session_id,n,r->>'sense',(r->>'correct')::boolean
    from jsonb_array_elements(results) with ordinality e(r,n);
end $$;
revoke all on function public.talesaurus_finish(uuid,uuid,text,jsonb,date) from public,anon;
grant execute on function public.talesaurus_finish(uuid,uuid,text,jsonb,date) to authenticated;

-- {sense: [[day, right, finished], ...]} from Listen and Match. Right means no slip in either that day.
-- Finished means the word was also matched that day.
create function public.talesaurus_practice(learner uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or owner_id is distinct from learner or not talesaurus.can_read_k() then
    raise exception 'Wrong account' using errcode='42501';
  end if;
  return (select coalesce(jsonb_object_agg(sense_id,days),'{}') from (
    select sense_id,jsonb_agg(jsonb_build_array(day,no_slip,matched) order by day) as days from (
      select a.sense_id,s.day,bool_and(a.correct) as no_slip,bool_or(s.activity='match') as matched
      from talesaurus.practice_sessions s
      join talesaurus.practice_attempts a on a.account=s.account and a.session_id=s.id
      where s.account=owner_id and s.activity in ('listen','match') and a.sense_id is not null
      group by a.sense_id,s.day) by_day
    group by sense_id) by_sense);
end $$;
revoke all on function public.talesaurus_practice(uuid) from public,anon;
grant execute on function public.talesaurus_practice(uuid) to authenticated;
notify pgrst,'reload schema';
