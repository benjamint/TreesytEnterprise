-- Calls the `emails` function when something is due. Needs Supabase, so the tests skip this file.
-- The address belongs to this project; change it when moving to another one.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create function private.send_emails() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.queue_reminders();
  if exists (select 1 from private.emails_due()) then
    perform net.http_post(url := 'https://nhavjanihlojmdhtgasr.supabase.co/functions/v1/emails', body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end $$;
revoke all on function private.send_emails() from public;

select cron.schedule('send-emails', '* * * * *', 'select private.send_emails()');
-- The scheduler logs every run, so keep a week.
select cron.schedule('tidy-schedule-log', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
