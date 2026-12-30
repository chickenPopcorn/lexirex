-- Only administrators provision a deck. The file name alone never grants access.
create policy "Read own private LexiRex deck" on storage.objects
for select to authenticated
using (bucket_id = 'lexirex' and name = ('decks/' || (select auth.uid())::text || '.json'));
