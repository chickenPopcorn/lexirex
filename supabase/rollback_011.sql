-- Undo 011. BEGIN before this script and COMMIT after the checks in MIGRATION.md.
-- Redeploy the old client first. Run this before rollback_010.sql.
-- Stops while a later grade has words, because the old functions would refuse their saved answers.
-- A learner in another grade returns to Kindergarten. Known words, rounds and receipts stay.
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.talesaurus_grades()') is null then
    raise exception '011 is not applied. Nothing to roll back.';
  end if;
  if exists(select from talesaurus.grade_words where grade<>'K') then
    raise exception 'A later grade has words. Take them out first.';
  end if;
end $$;
create or replace function pg_temp.restored(target regprocedure, variadic pairs text[]) returns text
language plpgsql as $$
declare
  body text := pg_get_functiondef(target);
begin
  for i in 1..array_length(pairs,1) by 2 loop
    if strpos(body,pairs[i])=0 then raise exception '% does not contain: %',target,pairs[i]; end if;
    body:=replace(body,pairs[i],pairs[i+1]);
  end loop;
  return body;
end $$;
do $$
declare catalog text;
begin
  execute pg_temp.restored('public.talesaurus_sync(uuid,uuid,jsonb)',
    $q$field='grade' and jsonb_typeof(edit->'value')='string'
       and (edit->>'value'='K' or talesaurus.can_read(edit->>'value')) then$q$,
    $q$field='grade' and edit->'value'='"K"'::jsonb then$q$,
    $q$if not talesaurus.can_read_sense(sid) then$q$,
    $q$if not talesaurus.can_read_k() or not exists(
        select from talesaurus.grade_words where grade='K' and sense_id=sid
      ) then$q$,
    $q$set grade=edit->>'value',$q$, $q$set grade='K',$q$);
  execute pg_temp.restored('public.talesaurus_finish(uuid,uuid,text,jsonb,date)',
    $q$not exists(select from talesaurus.deck_access where account=owner_id)$q$,
    $q$not talesaurus.can_read_k()$q$,
    $q$not talesaurus.can_read_sense(r->>'sense')$q$,
    $q$not exists(
          select from talesaurus.grade_words where grade='K' and sense_id=r->>'sense')$q$);
  execute pg_temp.restored('public.talesaurus_practice(uuid)',
    $q$not exists(select from talesaurus.deck_access where account=owner_id)$q$,
    $q$not talesaurus.can_read_k()$q$);
  catalog:=pg_temp.restored('public.talesaurus_catalog(text)',
    $q$talesaurus_catalog(level text DEFAULT 'K'::text)$q$, 'talesaurus_catalog()',
    'talesaurus.can_read(level)', 'talesaurus.can_read_k()',
    'grade=level', $q$grade='K'$q$);
  drop function public.talesaurus_catalog(text);
  execute catalog;
end $$;
revoke all on function public.talesaurus_catalog() from public,anon;
grant execute on function public.talesaurus_catalog() to authenticated;
drop function public.talesaurus_grades();
drop function talesaurus.can_read_sense(text);
drop function talesaurus.can_read(text);
update talesaurus.learners set grade='K',grade_version=gen_random_uuid() where grade<>'K';
delete from talesaurus.deck_access where grade<>'K';
delete from talesaurus.grades where id<>'K';
alter table talesaurus.grades drop constraint grades_id_check;
notify pgrst,'reload schema';
