-- A division belongs to a dictionary sense. Leave the spelling and its ID unchanged.
alter table lexirex.word_senses add column word_breaks text
  check (word_breaks is null or (
    replace(word_breaks,'·','') = spelling
    and word_breaks !~ '(^|[^a-zA-Z])·|·([^a-zA-Z]|$)'
  ));

-- Invoke with the reviewed metadata cards array, after inserting the associated senses.
create function lexirex.apply_word_breaks(cards jsonb) returns integer
language plpgsql set search_path='' as $$
declare n integer;
begin
  if jsonb_typeof(cards) is distinct from 'array' or jsonb_array_length(cards)=0 then
    raise exception 'Expected reviewed card rows';
  end if;
  update lexirex.word_senses s set word_breaks=c->>'wordBreaks'
    from jsonb_array_elements(cards) c
    where s.id=c->>'id' and s.spelling=c->>'spelling'
      and jsonb_typeof(c->'wordBreaks')='string';
  get diagnostics n = row_count;
  if n <> jsonb_array_length(cards) then
    raise exception 'Missing, duplicate or mismatched word divisions';
  end if;
  return n;
end $$;
revoke all on function lexirex.apply_word_breaks(jsonb) from public, anon, authenticated;

create or replace function public.lexirex_catalog() returns jsonb language sql stable security definer
set search_path='' as $$
  select case when lexirex.can_read_k() then jsonb_build_object(
    'deck', (select jsonb_agg(jsonb_build_object('id',s.id,'word',s.spelling,'wordBreaks',s.word_breaks,
      'ipa',s.ipa,'meaning',s.gloss,'alt',s.alt) || m.media order by g.ordinal)
      from lexirex.grade_words g join lexirex.word_senses s on s.id=g.sense_id
      join (select sense_id,jsonb_object_agg(slot,path) media from lexirex.assets
        where grade='K' and sense_id is not null group by sense_id) m using(sense_id)
      where g.grade='K'),
    'extras', (select coalesce(jsonb_object_agg(slot,path),'{}') from lexirex.assets
      where grade='K' and sense_id is null)) end
$$;
revoke all on function public.lexirex_catalog() from public,anon;
grant execute on function public.lexirex_catalog() to authenticated;
