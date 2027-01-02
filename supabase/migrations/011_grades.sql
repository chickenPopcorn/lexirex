-- Let a grown-up choose the grade. Run in one transaction after 010, before the new client ships.
-- Old clients and the old Worker keep working, because a call without a grade still means Kindergarten.
-- Adds no words. Grade 1 stays closed in the app until it has some. See ../MIGRATION.md.
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.talesaurus_grades()') is not null then
    raise exception '011 is already applied';
  end if;
  if to_regprocedure('public.talesaurus_practice(uuid)') is null then
    raise exception 'Apply 010 first';
  end if;
end $$;

-- The list sorts by number, so nothing else may become a grade.
alter table talesaurus.grades add constraint grades_id_check check (id ~ '^(K|[1-9]|1[0-2])$');
insert into talesaurus.grades values ('1','Grade 1');
-- Whoever reads Kindergarten may read Grade 1.
insert into talesaurus.deck_access select account,'1' from talesaurus.deck_access where grade='K';

create function talesaurus.can_read(wanted text) returns boolean language sql stable security definer
set search_path='' as $$
  select exists(select from talesaurus.deck_access where account=auth.uid() and grade=wanted)
$$;
-- A word can be saved and practiced while any grade that holds it is open to this account.
create function talesaurus.can_read_sense(wanted text) returns boolean language sql stable security definer
set search_path='' as $$
  select exists(select from talesaurus.grade_words join talesaurus.deck_access using(grade)
    where account=auth.uid() and sense_id=wanted)
$$;
revoke all on function talesaurus.can_read(text), talesaurus.can_read_sense(text)
  from public,anon,authenticated;

-- [{"id":"K","label":"Kindergarten","words":1993}, ...] in school order, only what this account may read.
create function public.talesaurus_grades() returns jsonb language sql stable security definer
set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'label',g.label,'words',
      (select count(*) from talesaurus.grade_words w where w.grade=g.id))
    order by case g.id when 'K' then 0 else g.id::integer end),'[]')
  from talesaurus.grades g where talesaurus.can_read(g.id)
$$;
revoke all on function public.talesaurus_grades() from public,anon;
grant execute on function public.talesaurus_grades() to authenticated;

-- Change only the lines that name Kindergarten, and stop if one is not where 010 left it. The live
-- definition carries every other setting, and it differs by whether 007 was applied.
create or replace function pg_temp.rewritten(target regprocedure, variadic pairs text[]) returns text
language plpgsql as $$
declare
  body text := pg_get_functiondef(target);
begin
  for i in 1..array_length(pairs,1) by 2 loop
    if strpos(body,pairs[i])=0 then raise exception '% does not contain: %',target,pairs[i]; end if;
    body:=replace(body,pairs[i],pairs[i+1]);
  end loop;
  if strpos(body,'can_read_k')>0 or strpos(body,'grade=''K''')>0 then
    raise exception '% still names one grade',target;
  end if;
  return body;
end $$;
do $$
declare catalog text;
begin
  execute pg_temp.rewritten('public.talesaurus_sync(uuid,uuid,jsonb)',
    $q$field='grade' and edit->'value'='"K"'::jsonb then$q$,
    $q$field='grade' and jsonb_typeof(edit->'value')='string'
       and (edit->>'value'='K' or talesaurus.can_read(edit->>'value')) then$q$,
    $q$if not talesaurus.can_read_k() or not exists(
        select from talesaurus.grade_words where grade='K' and sense_id=sid
      ) then$q$,
    $q$if not talesaurus.can_read_sense(sid) then$q$,
    $q$set grade='K',$q$, $q$set grade=edit->>'value',$q$);
  execute pg_temp.rewritten('public.talesaurus_finish(uuid,uuid,text,jsonb,date)',
    $q$not talesaurus.can_read_k()$q$,
    $q$not exists(select from talesaurus.deck_access where account=owner_id)$q$,
    $q$not exists(
          select from talesaurus.grade_words where grade='K' and sense_id=r->>'sense')$q$,
    $q$not talesaurus.can_read_sense(r->>'sense')$q$);
  execute pg_temp.rewritten('public.talesaurus_practice(uuid)',
    $q$not talesaurus.can_read_k()$q$,
    $q$not exists(select from talesaurus.deck_access where account=owner_id)$q$);
  -- Two versions would make a call without a grade ambiguous, so the old signature goes.
  catalog:=pg_temp.rewritten('public.talesaurus_catalog()',
    'talesaurus_catalog()', $q$talesaurus_catalog(level text default 'K')$q$,
    'talesaurus.can_read_k()', 'talesaurus.can_read(level)',
    $q$grade='K'$q$, 'grade=level');
  drop function public.talesaurus_catalog();
  execute catalog;
end $$;
revoke all on function public.talesaurus_catalog(text) from public,anon;
grant execute on function public.talesaurus_catalog(text) to authenticated;
notify pgrst,'reload schema';
