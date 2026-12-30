-- Undoes 005 under the original names. After 008, run rollback_008.sql first.
-- BEGIN before this script. Reapply 001_progress.sql and COMMIT in the same transaction.
set local lock_timeout='5s';
lock table lexirex.learners, public.lexirex_progress in access exclusive mode;
drop trigger frozen on public.lexirex_progress;
insert into public.lexirex_progress(account,fields,receipts)
select account,lexirex.snapshot(account),receipts from lexirex.learners
on conflict(account) do update set fields=excluded.fields,receipts=excluded.receipts;
create or replace function public.lexirex_catalog() returns jsonb language sql stable
security definer set search_path='' as $$ select null::jsonb $$;
notify pgrst,'reload schema';
