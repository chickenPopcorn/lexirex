-- Only put reviewed catalog exports in this private bucket. No browser uploads.
insert into storage.buckets(id,name,public) values ('lexirex','lexirex',false)
on conflict(id) do update set public=false;
create policy "Read released LexiRex catalog" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name='catalog.json');
create policy "Read own permitted example pack" on storage.objects for select to authenticated
using (bucket_id='lexirex' and name=('examples/'||(select auth.uid())::text||'.json'));
