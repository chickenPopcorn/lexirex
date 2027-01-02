-- Append one or more words to one grade. Run inside a transaction after checking R2 readback. This function is private
-- to the import connection and never grants a new account access to the deck. A spelling can already be
-- there with another meaning, but a sense belongs to the grade that taught it first.
create or replace function pg_temp.append_words(level text, pack jsonb, prior_count integer, voice_count integer)
returns integer language plpgsql set search_path='' as $$
declare
  added integer := jsonb_array_length(pack->'cards');
begin
  lock table talesaurus.grade_words in share row exclusive mode;
  if coalesce(added,0) < 1 or
     (select count(*) from talesaurus.grade_words where grade=level) <> prior_count or
     (select coalesce(max(ordinal),0) from talesaurus.grade_words where grade=level) <> prior_count
  then raise exception 'Unexpected deck size'; end if;
  if exists (select from jsonb_array_elements(pack->'cards') with ordinality as t(c,n)
    where (c->>'ordinal')::integer is distinct from n or
      nullif(trim(c->>'gloss'),'') is null or nullif(trim(c->>'ipa'),'') is null or
      nullif(trim(c->>'alt'),'') is null)
  then raise exception 'Invalid card order or fields'; end if;
  insert into talesaurus.words select c->>'spelling' from jsonb_array_elements(pack->'cards') c
    on conflict do nothing;
  insert into talesaurus.word_senses(id,spelling,ipa,gloss,alt)
    select id,spelling,ipa,gloss,alt from jsonb_to_recordset(pack->'cards')
      as c(id text,spelling text,ipa text,gloss text,alt text);
  insert into talesaurus.grade_words
    select level,id,prior_count+ordinal from jsonb_to_recordset(pack->'cards')
      as c(id text,ordinal integer);
  insert into talesaurus.assets(grade,sense_id,slot,path,sha256,bytes,mime)
    select level,a.sense_id,a.slot,a.path,a.sha256,a.bytes,a.mime from jsonb_to_recordset(pack->'assets')
      as a(sense_id text,slot text,path text,sha256 text,bytes integer,mime text)
      join talesaurus.grade_words g on g.grade=level and g.ordinal>prior_count and a.sense_id=g.sense_id;
  if jsonb_array_length(pack->'assets') is distinct from 2*added+voice_count or
    (select count(*) from talesaurus.assets a join talesaurus.grade_words g using(grade,sense_id)
       where grade=level and ordinal>prior_count) <> 2*added+voice_count or
    exists(select from talesaurus.grade_words g left join talesaurus.assets a using(grade,sense_id)
      where grade=level and ordinal>prior_count group by g.sense_id
      having count(*) filter(where slot='src' and mime='image/webp')<>1
          or count(*) filter(where slot='voice' and mime='audio/mpeg')<>1
          or count(*) filter(where slot='meaningVoice' and mime<>'audio/mpeg')>0)
  then raise exception 'Incomplete or unrelated media'; end if;
  return added;
end $$;
