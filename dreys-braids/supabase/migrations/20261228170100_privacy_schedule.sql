-- Runs the nightly clean-up. Needs Supabase, so the tests skip this file. Stored photos can only be deleted through
-- the storage service, which the `cleanup` function does.
create function private.nightly() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.tidy();
  if exists (select 1 from public.stale_photos()) then
    perform net.http_post(url := 'https://nhavjanihlojmdhtgasr.supabase.co/functions/v1/cleanup', body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end $$;
revoke all on function private.nightly() from public;
select cron.schedule('privacy-cleanup', '41 2 * * *', 'select private.nightly()');
