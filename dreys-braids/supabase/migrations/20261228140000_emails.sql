-- Emails to clients and the owner.
--
-- A change to a booking adds a row to private.emails. Once a minute the schedule in the next migration calls the
-- `emails` function, which claims what is due, sends it and reports back. Failures are tried again later.

create table private.emails (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  to_owner boolean not null,
  kind text not null check (kind in ('received', 'confirmed', 'moved', 'cancelled', 'reminder', 'new', 'client_moved', 'client_cancelled')),
  -- When the appointment was as this was queued, so a moved booking gets a new reminder.
  date date not null,
  start int not null,
  -- Copied here so the daily limit still counts after a booking is deleted.
  address text not null default '',
  created_at timestamptz not null default now(),
  send_after timestamptz not null default now(),
  attempts int not null default 0,
  sent_at timestamptz,
  error text
);
create index emails_booking on private.emails (booking_id);
create index emails_due on private.emails (send_after) where sent_at is null;
alter table private.emails enable row level security;

create function private.valid_email(address text) returns boolean
language sql immutable set search_path = '' as $$ select address ~ '^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$' $$;

create function private.queue_email(b public.bookings, for_owner boolean, what text, wait interval default '0') returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not for_owner and not private.valid_email(b.client_email) then return; end if;
  -- Only the latest news matters. The owner hasn't heard of a new booking yet, so a move stays "new".
  if what = 'client_moved' and exists (select 1 from private.emails where booking_id = b.id and kind = 'new' and sent_at is null) then return; end if;
  delete from private.emails where booking_id = b.id and to_owner = for_owner and sent_at is null;
  insert into private.emails (booking_id, to_owner, kind, date, start, address, send_after)
  values (b.id, for_owner, what, b.date, b.start, case when for_owner then '' else lower(b.client_email) end, now() + wait);
end $$;

create function private.on_booking() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare
  by_owner boolean := private.is_owner();
  -- Leaves the owner time to press Undo.
  wait interval := case when by_owner then interval '20 seconds' else interval '0' end;
begin
  if private.minutes_until(new.date, new.start) <= 0 then return null; end if;
  if tg_op = 'INSERT' then
    perform private.queue_email(new, false, case new.status when 'confirmed' then 'confirmed' else 'received' end);
    perform private.queue_email(new, true, 'new');
  elsif new.status = 'cancelled' and old.status in ('pending', 'confirmed') then
    perform private.queue_email(new, false, 'cancelled', wait);
    if not by_owner then perform private.queue_email(new, true, 'client_cancelled'); end if;
  elsif new.status in ('pending', 'confirmed') and (new.date, new.start) is distinct from (old.date, old.start) then
    perform private.queue_email(new, false, 'moved', wait);
    if not by_owner then perform private.queue_email(new, true, 'client_moved'); end if;
  elsif new.status = 'confirmed' and old.status in ('pending', 'cancelled') then
    perform private.queue_email(new, false, 'confirmed', wait);
  end if;
  return null;
end $$;
create trigger booking_emails after insert or update of status, date, start on public.bookings for each row execute function private.on_booking();

/** The day before, unless the client heard from us in the last 12 hours or it is nearly time. */
create function private.queue_reminders() returns void
language sql volatile security definer set search_path = '' as $$
  insert into private.emails (booking_id, to_owner, kind, date, start, address)
  select b.id, false, 'reminder', b.date, b.start, lower(b.client_email) from public.bookings b
  where b.status = 'confirmed' and b.date - private.studio_now()::date between 0 and 1
    and private.minutes_until(b.date, b.start) between 180 and 1440 and private.valid_email(b.client_email)
    and not exists (select 1 from private.emails e where e.booking_id = b.id and not e.to_owner
      and ((e.kind = 'reminder' and (e.date, e.start) = (b.date, b.start)) or e.sent_at is null or e.sent_at > now() - interval '12 hours'));
$$;

create function private.emails_due() returns setof private.emails
language sql stable security definer set search_path = '' as $$
  select * from private.emails where sent_at is null and send_after <= now() and attempts < 6 and created_at > now() - interval '24 hours';
$$;

/** For the `emails` function: hands out what is due, each one to a single caller for the next five minutes. */
create function public.claim_emails() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare found jsonb;
begin
  -- News that is no longer true, such as a cancellation that was undone.
  delete from private.emails e using public.bookings b
  where b.id = e.booking_id and e.sent_at is null and (private.minutes_until(b.date, b.start) <= 0 or not case
    when e.kind = 'received' then b.status = 'pending'
    when e.kind = 'confirmed' then b.status = 'confirmed'
    when e.kind = 'reminder' then b.status = 'confirmed' and (e.date, e.start) = (b.date, b.start)
    when e.kind in ('cancelled', 'client_cancelled') then b.status = 'cancelled'
    else b.status in ('pending', 'confirmed') end);

  with due as (
    select e.id from private.emails e
    where e.id in (select d.id from private.emails_due() d)
      -- Nobody can use the booking form to flood an inbox.
      and (select count(*) from private.emails s where s.to_owner = e.to_owner and s.address = e.address and s.sent_at > now() - interval '24 hours') < case when e.to_owner then 60 else 10 end
    order by e.created_at limit 20 for update skip locked
  ), mine as (
    update private.emails e set attempts = attempts + 1, send_after = now() + interval '5 minutes' from due where e.id = due.id returning e.*
  )
  select jsonb_agg(jsonb_build_object(
    'id', m.id, 'kind', m.kind,
    'to', case when m.to_owner then (select jsonb_agg(u.email) from auth.users u join private.owners o on o.user_id = u.id) else jsonb_build_array(b.client_email) end,
    'replyTo', nullif(case when m.to_owner then case when private.valid_email(b.client_email) then b.client_email end when private.valid_email(s.settings ->> 'email') then s.settings ->> 'email' end, ''),
    'studio', s.settings ->> 'name', 'currency', s.settings ->> 'currency',
    'depositNote', case when b.lang = 'hu' then coalesce(nullif(s.settings #>> '{hu,depositNote}', ''), s.settings ->> 'depositNote') else s.settings ->> 'depositNote' end,
    'lang', case when m.to_owner then 'en' else b.lang end, 'status', b.status, 'ref', b.ref,
    'names', case when b.lang = 'hu' and not m.to_owner and b.hu is not null then b.hu else
      jsonb_build_object('styleName', b.style_name, 'sizeName', b.size_name, 'lengthName', b.length_name, 'addOnNames', to_jsonb(b.add_on_names)) end,
    'date', b.date, 'start', b.start, 'minutes', b.minutes, 'price', b.price, 'deposit', b.deposit, 'notice', (s.settings ->> 'cancelNoticeHours')::numeric,
    'address', case when b.status = 'confirmed' and not m.to_owner then s.settings ->> 'address' else '' end,
    'client', case when m.to_owner then jsonb_build_object('name', b.client_name, 'phone', b.client_phone, 'email', b.client_email, 'color', b.color, 'notes', b.notes, 'photo', b.photo is not null) end
  )) into found from mine m join public.bookings b on b.id = m.booking_id cross join public.studio s;
  return coalesce(found, '[]');
end $$;

create function public.finish_email(email_id uuid, problem text default null) returns void
language sql volatile security definer set search_path = '' as $$
  update private.emails set error = left(problem, 500), sent_at = case when problem is null then now() end where id = email_id;
$$;

revoke all on function private.valid_email(text), private.queue_email(public.bookings, boolean, text, interval), private.on_booking(), private.queue_reminders(), private.emails_due() from public;
revoke all on function public.claim_emails(), public.finish_email(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_emails(), public.finish_email(uuid, text) to service_role;
