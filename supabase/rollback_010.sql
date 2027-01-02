-- Undo 010, before or after 009. BEGIN before this script and COMMIT after the checks in MIGRATION.md.
-- Redeploy the old client first. Run this before rollback_008.sql.
-- Loses only the day of each round and the practice size, which the old shape cannot hold.
-- Rounds, attempts, known words, grade, position and receipts stay.
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.talesaurus_practice(uuid)') is null then
    raise exception '010 is not applied. Nothing to roll back.';
  end if;
  if to_regprocedure('public.talesaurus_grades()') is not null then
    raise exception 'Run rollback_011.sql first';
  end if;
end $$;
lock table talesaurus.practice_sessions, talesaurus.learners in access exclusive mode;
-- A column that 010 does not know holds later data, which the old functions would hide or drop.
do $$
declare extra text;
begin
  select string_agg(attrelid::regclass||'.'||attname,', ') into extra from pg_attribute
    join (values
      ('talesaurus.learners'::regclass,array['account','grade','grade_version','cursor_id','cursor_version',
        'receipts','practice','practice_version']),
      ('talesaurus.learner_word_progress',array['account','sense_id','known','version']),
      ('talesaurus.practice_sessions',array['account','id','activity','completed_at','day']),
      ('talesaurus.practice_attempts',array['account','session_id','ordinal','sense_id','correct'])
    ) expected(id,names) on attrelid=id
    where attnum>0 and not attisdropped and attname<>all(names);
  if extra is not null then raise exception 'Undo the later migration first. It added %.',extra; end if;
end $$;

create or replace function talesaurus.snapshot(owner_id uuid) returns jsonb language sql stable
set search_path='' as $$
  select (case when grade is null then '{}'::jsonb else
    jsonb_build_object('grade',jsonb_build_object('value',grade,'id',grade_version)) end)
    || (case when cursor_id is null then '{}'::jsonb else
    jsonb_build_object('cursor',jsonb_build_object('value',cursor_id,'id',cursor_version)) end)
    || coalesce((select jsonb_object_agg('known:'||sense_id,jsonb_build_object('value',known,'id',version))
      from talesaurus.learner_word_progress where account=owner_id),'{}'::jsonb)
  from talesaurus.learners where account=owner_id
$$;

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

drop function public.talesaurus_practice(uuid);
drop function public.talesaurus_finish(uuid,uuid,text,jsonb,date);
create function public.talesaurus_finish(learner uuid, session_id uuid, game text, results jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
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
  insert into talesaurus.practice_sessions(account,id,activity) values(owner_id,session_id,game)
    on conflict do nothing;
  if not found then return; end if;
  insert into talesaurus.practice_attempts(account,session_id,ordinal,sense_id,correct)
    select owner_id,session_id,n,r->>'sense',(r->>'correct')::boolean
    from jsonb_array_elements(results) with ordinality e(r,n);
end $$;
revoke all on function public.talesaurus_finish(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.talesaurus_finish(uuid,uuid,text,jsonb) to authenticated;

-- Dropping a column also drops its checks. Without CASCADE, this stops if anything newer needs one.
alter table talesaurus.learners drop column practice, drop column practice_version;
alter table talesaurus.practice_sessions drop column day;
notify pgrst,'reload schema';
