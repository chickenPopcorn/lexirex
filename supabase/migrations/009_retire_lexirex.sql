-- Remove the old API names and old bucket access once the new site is verified. See ../MIGRATION.md.
-- Deletes no table, row, bucket or stored object.
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.talesaurus_catalog()') is null then
    raise exception 'Apply 008 first';
  end if;
  if exists(select from storage.objects o where o.bucket_id='lexirex' and not exists(
    select from storage.objects n where n.bucket_id='talesaurus' and n.name=o.name
      and n.metadata->>'size' is not distinct from o.metadata->>'size'))
  then raise exception 'Copy every stored object to the talesaurus bucket first'; end if;
end $$;
drop function public.lexirex_catalog();
drop function public.lexirex_sync(uuid,uuid,jsonb);
drop function public.lexirex_finish(uuid,uuid,text,jsonb);
drop policy "Read released LexiRex catalog" on storage.objects;
drop policy "Read own permitted example pack" on storage.objects;
drop policy "Read own private LexiRex deck" on storage.objects;
drop policy "Read assigned K media" on storage.objects;
notify pgrst,'reload schema';
