-- Non-exposed application schema. No direct client access, including future tables.
create schema lexirex;
revoke all on schema lexirex from public, anon, authenticated;
create table lexirex.grades (id text primary key, label text not null);
insert into lexirex.grades values ('K','Kindergarten');
create table lexirex.words (spelling text primary key check (btrim(spelling) <> ''));
create table lexirex.word_senses (
  id text primary key check (id ~ '^[a-z0-9._-]{1,96}$'),
  spelling text not null references lexirex.words,
  ipa text not null, gloss text not null, alt text not null,
  locale text not null default 'en-US'
);
create index senses_by_word on lexirex.word_senses(spelling);
create table lexirex.grade_words (
  grade text references lexirex.grades, sense_id text references lexirex.word_senses,
  ordinal integer not null check (ordinal > 0),
  primary key(grade,sense_id), unique(grade,ordinal)
);
create table lexirex.deck_access (
  account uuid references auth.users(id) on delete cascade,
  grade text references lexirex.grades, primary key(account,grade)
);
create table lexirex.assets (
  id bigint generated always as identity primary key,
  grade text not null references lexirex.grades, sense_id text,
  slot text not null, path text not null, sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  bytes integer not null check (bytes>0), mime text not null check (mime in ('image/webp','audio/mpeg')),
  foreign key(grade,sense_id) references lexirex.grade_words,
  check (path='media/'||grade||'/'||sha256||case mime when 'audio/mpeg' then '.mp3' else '.webp' end),
  check (case when sense_id is null then slot='illustrations' or slot ~ '^(sounds|relationArt)[.][a-z]+$'
         else slot in ('src','voice','meaningVoice') end)
);
create unique index asset_slot on lexirex.assets(grade,coalesce(sense_id,''),slot);
create index asset_path on lexirex.assets(path);
-- A future permitted example must carry its own account, edition, rights and span.
create table lexirex.book_examples (
  id bigint generated always as identity primary key,
  account uuid not null references auth.users(id) on delete cascade,
  sense_id text not null references lexirex.word_senses, edition text not null,
  location text not null, rights text not null, sentence text not null,
  start_offset integer not null, end_offset integer not null, voice_path text,
  check (0<=start_offset and start_offset<end_offset and end_offset<=char_length(sentence)),
  unique(account,sense_id,edition,location,start_offset)
);
create table lexirex.learners (
  account uuid primary key references auth.users(id) on delete cascade,
  grade text references lexirex.grades, grade_version uuid,
  cursor_id text references lexirex.word_senses, cursor_version uuid,
  receipts uuid[] not null default '{}' check (cardinality(receipts)<=256),
  check ((grade is null)=(grade_version is null)),
  check ((cursor_id is null)=(cursor_version is null))
);
create table lexirex.learner_word_progress (
  account uuid references lexirex.learners on delete cascade,
  sense_id text references lexirex.word_senses,
  known boolean not null, version uuid not null, primary key(account,sense_id)
);
create table lexirex.practice_sessions (
  account uuid references lexirex.learners on delete cascade,
  id uuid, activity text not null check (activity in ('listen','match','spell','meaning','odd','relations')),
  completed_at timestamptz not null default now(), primary key(account,id)
);
create table lexirex.practice_attempts (
  account uuid, session_id uuid, ordinal integer check(ordinal>0),
  sense_id text references lexirex.word_senses, correct boolean not null,
  primary key(account,session_id,ordinal),
  foreign key(account,session_id) references lexirex.practice_sessions on delete cascade
);
create index attempts_by_sense on lexirex.practice_attempts(account,sense_id);
do $$
declare t regclass;
begin
  for t in select oid::regclass from pg_class where relnamespace='lexirex'::regnamespace and relkind='r'
  loop execute format('alter table %s enable row level security',t); end loop;
end $$;
revoke all on all tables in schema lexirex from public,anon,authenticated;

-- Only the administrative import uses this function. The pack contains metadata, never binaries.
create function lexirex.import_k(owner_id uuid, pack jsonb) returns void
language plpgsql set search_path='' as $$
begin
  insert into lexirex.words select distinct v->>'spelling' from jsonb_array_elements(pack->'cards') v;
  insert into lexirex.word_senses(id,spelling,ipa,gloss,alt)
    select id,spelling,ipa,gloss,alt from jsonb_to_recordset(pack->'cards')
      as c(id text,spelling text,ipa text,gloss text,alt text);
  insert into lexirex.grade_words
    select 'K',id,ordinal from jsonb_to_recordset(pack->'cards') as c(id text, ordinal integer);
  insert into lexirex.assets(grade,sense_id,slot,path,sha256,bytes,mime)
    select 'K',sense_id,slot,path,sha256,bytes,mime from jsonb_to_recordset(pack->'assets')
      as a(sense_id text,slot text,path text,sha256 text,bytes integer,mime text);
  if not exists(select from lexirex.grade_words) or exists(
    select from lexirex.grade_words g left join lexirex.assets a using(grade,sense_id)
    group by g.grade,g.sense_id having count(a.id)<>3
  ) then raise exception 'Incomplete deck'; end if;
  insert into lexirex.deck_access values(owner_id,'K');
end $$;
revoke all on function lexirex.import_k(uuid,jsonb) from public,anon,authenticated;

create function lexirex.can_read_k() returns boolean language sql stable security definer
set search_path='' as $$
  select exists(select from lexirex.deck_access where account=auth.uid() and grade='K')
$$;
revoke all on function lexirex.can_read_k() from public,anon;
grant execute on function lexirex.can_read_k() to authenticated;
create policy "Read assigned K media" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name like 'media/K/%' and (select lexirex.can_read_k()));
-- Preserve old clients while making revocation effective for both formats.
alter policy "Read own private LexiRex deck" on storage.objects
using (bucket_id='lexirex' and name='decks/'||(select auth.uid())::text||'.json'
       and (select lexirex.can_read_k()));

create function public.lexirex_catalog() returns jsonb language sql stable security definer
set search_path='' as $$
  select case when lexirex.can_read_k() then jsonb_build_object(
    'deck', (select jsonb_agg(jsonb_build_object('id',s.id,'word',s.spelling,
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
