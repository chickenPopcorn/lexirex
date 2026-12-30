-- One private document per learner. Each field carries the id of its last edit.
create table if not exists public.lexirex_progress (
  account uuid primary key references auth.users(id) on delete cascade,
  fields jsonb not null default '{}',
  receipts uuid[] not null default '{}'
);
alter table public.lexirex_progress enable row level security;
revoke all on public.lexirex_progress from public, anon, authenticated;

-- Run the read/modify/write under a per-account row lock. No client-provided owner.
create or replace function public.lexirex_sync(
  learner uuid, operation uuid default null, changes jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  doc jsonb;
  ids uuid[];
  conflicts jsonb := '{}';
  field text;
  edit jsonb;
  old_value jsonb;
begin
  if owner_id is null or learner is distinct from owner_id then
    raise exception 'Wrong account' using errcode = '42501';
  end if;
  insert into public.lexirex_progress(account) values(owner_id) on conflict do nothing;
  select p.fields,p.receipts into doc,ids from public.lexirex_progress p
    where p.account=owner_id for update;
  if operation is null or operation=any(ids) then
    return jsonb_build_object('fields',doc,'conflicts',conflicts);
  end if;
  if jsonb_typeof(changes) is distinct from 'object' or octet_length(changes::text)>65536 then
    raise exception 'Invalid change set';
  end if;
  for field,edit in select * from jsonb_each(changes) loop
    if not coalesce(
      (field='grade' and edit->>'value'='K' and jsonb_typeof(edit->'value')='string')
      or (field='cursor' and jsonb_typeof(edit->'value')='string' and edit->>'value' ~ '^[a-z0-9._-]{1,96}$')
      or (field ~ '^(member|known):[a-z0-9._-]{1,96}$' and jsonb_typeof(edit->'value')='boolean'),
      false) then
      raise exception 'Invalid learner field';
    end if;
    old_value := doc->field;
    if old_value->>'id' is distinct from edit->>'base' then
      if field='cursor' or old_value->'value'=edit->'value' then
        continue;
      end if;
      conflicts := conflicts || jsonb_build_object(field,edit->'value');
      continue;
    end if;
    doc := doc || jsonb_build_object(field,jsonb_build_object('value',edit->'value','id',operation));
  end loop;
  if octet_length(doc::text)>262144 then raise exception 'Progress too large'; end if;
  -- Do not acknowledge a conflict as fully saved. An uncertain retry will return it again.
  if conflicts = '{}'::jsonb then ids:=array_prepend(operation,ids[1:255]); end if;
  update public.lexirex_progress set fields=doc,receipts=ids where account=owner_id;
  return jsonb_build_object('fields',doc,'conflicts',conflicts);
end;
$$;
revoke all on function public.lexirex_sync(uuid,uuid,jsonb) from public,anon;
grant execute on function public.lexirex_sync(uuid,uuid,jsonb) to authenticated;
