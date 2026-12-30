-- Short editorial context belongs to one sense. The spelling stays the audio and exercise target.
alter table lexirex.word_senses add column context_phrase text
  check (context_phrase is null or (
    length(context_phrase) <= 44 and context_phrase <> spelling
    and context_phrase ~ '^[A-Za-z]+([''’-][A-Za-z]+)*( [A-Za-z]+([''’-][A-Za-z]+)*){1,7}$'
    and strpos(' ' || context_phrase || ' ', ' ' || spelling || ' ') > 0
    and strpos(substring(' ' || context_phrase || ' ' from
      strpos(' ' || context_phrase || ' ', ' ' || spelling || ' ') + 1), ' ' || spelling || ' ') = 0
  ));

-- Apply reviewed metadata after the senses exist, in the same import transaction.
-- Rows without contextPhrase leave existing values alone.
create function lexirex.apply_context_phrases(cards jsonb) returns integer
language plpgsql set search_path='' as $$
declare n integer;
begin
  if jsonb_typeof(cards) is distinct from 'array' then
    raise exception 'Expected reviewed card rows';
  end if;
  update lexirex.word_senses s set context_phrase=c->>'contextPhrase'
    from jsonb_array_elements(cards) c
    where s.id=c->>'id' and s.spelling=c->>'spelling' and s.gloss=c->>'gloss'
      and jsonb_typeof(c->'contextPhrase')='string';
  get diagnostics n = row_count;
  if n <> (select count(*) from jsonb_array_elements(cards) c where c ? 'contextPhrase') then
    raise exception 'Invalid, duplicate or mismatched context phrases';
  end if;
  return n;
end $$;
revoke all on function lexirex.apply_context_phrases(jsonb) from public, anon, authenticated;

create or replace function public.lexirex_catalog() returns jsonb language sql stable security definer
set search_path='' as $$
  select case when lexirex.can_read_k() then jsonb_build_object(
    'deck', (select jsonb_agg(jsonb_build_object('id',s.id,'word',s.spelling,'wordBreaks',s.word_breaks,
      'contextPhrase',s.context_phrase,'ipa',s.ipa,'meaning',s.gloss,'alt',s.alt) || m.media order by g.ordinal)
      from lexirex.grade_words g join lexirex.word_senses s on s.id=g.sense_id
      join (select sense_id,jsonb_object_agg(slot,path) media from lexirex.assets
        where grade='K' and sense_id is not null group by sense_id) m using(sense_id)
      where g.grade='K'),
    'extras', (select coalesce(jsonb_object_agg(slot,path),'{}') from lexirex.assets
      where grade='K' and sense_id is null)) end
$$;
revoke all on function public.lexirex_catalog() from public,anon;
grant execute on function public.lexirex_catalog() to authenticated;
