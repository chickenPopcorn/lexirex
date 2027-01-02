-- Short context phrases for the live project, which went from 006 to 008 without 007. Grade 1 cards use them.
-- Run in one transaction after 011. Changes nothing where 007 was applied. Shows no phrase by itself.
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.talesaurus_catalog(text)') is null then
    raise exception 'Apply 011 first';
  end if;
end $$;
alter table talesaurus.word_senses add column if not exists context_phrase text
  check (context_phrase is null or (
    length(context_phrase) <= 44 and context_phrase <> spelling
    and context_phrase ~ '^[A-Za-z]+([''’-][A-Za-z]+)*( [A-Za-z]+([''’-][A-Za-z]+)*){1,7}$'
    and strpos(' ' || context_phrase || ' ', ' ' || spelling || ' ') > 0
    and strpos(substring(' ' || context_phrase || ' ' from
      strpos(' ' || context_phrase || ' ', ' ' || spelling || ' ') + 1), ' ' || spelling || ' ') = 0
  ));

-- Apply reviewed metadata after the senses exist, in the same import transaction.
-- Rows without contextPhrase leave existing values alone.
create or replace function talesaurus.apply_context_phrases(cards jsonb) returns integer
language plpgsql set search_path='' as $$
declare n integer;
begin
  if jsonb_typeof(cards) is distinct from 'array' then
    raise exception 'Expected reviewed card rows';
  end if;
  update talesaurus.word_senses s set context_phrase=c->>'contextPhrase'
    from jsonb_array_elements(cards) c
    where s.id=c->>'id' and s.spelling=c->>'spelling' and s.gloss=c->>'gloss'
      and jsonb_typeof(c->'contextPhrase')='string';
  get diagnostics n = row_count;
  if n <> (select count(*) from jsonb_array_elements(cards) c where c ? 'contextPhrase') then
    raise exception 'Invalid, duplicate or mismatched context phrases';
  end if;
  return n;
end $$;
revoke all on function talesaurus.apply_context_phrases(jsonb) from public, anon, authenticated;

-- The same signature keeps its grants.
do $$
declare
  body text := pg_get_functiondef('public.talesaurus_catalog(text)'::regprocedure);
  line constant text := $q$'wordBreaks',s.word_breaks,$q$;
begin
  if strpos(body,'context_phrase')=0 then
    if strpos(body,line)=0 then raise exception 'The catalog is not where 011 left it'; end if;
    execute replace(body,line,line||$q$'contextPhrase',s.context_phrase,$q$);
  end if;
end $$;
notify pgrst,'reload schema';
