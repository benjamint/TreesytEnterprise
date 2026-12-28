-- Bookings the owner adds herself, for clients who call or write.

/**
 * Any time from today on that doesn't overlap another booking, also outside opening hours: the studio page warns about those.
 * The owner sets the price and length, so they are taken as given. Phone and email may be blank.
 */
create function public.add_booking(booking jsonb) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare n public.bookings; new_id uuid;
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  n := jsonb_populate_record(null::public.bookings, booking);
  if n.date is null or n.start is null or n.minutes is null or n.date < private.studio_now()::date or n.start + n.minutes > 1440
    or trim(coalesce(n.client_name, '')) = '' then raise exception 'invalid'; end if;
  perform private.lock_calendar();
  if exists (select 1 from public.bookings b where b.date = n.date and b.status in ('pending', 'confirmed')
    and n.start < b.start + b.minutes and n.start + n.minutes > b.start) then raise exception 'taken'; end if;
  insert into public.bookings (ref, style_id, style_name, size_name, length_name, add_on_names, hu, color, price, deposit, minutes, date, start,
    client_name, client_phone, client_email, notes, lang, status)
  values (private.new_ref(), n.style_id, n.style_name, coalesce(n.size_name, ''), coalesce(n.length_name, ''), coalesce(n.add_on_names, '{}'), n.hu,
    n.color, n.price, n.deposit, n.minutes, n.date, n.start,
    trim(n.client_name), trim(coalesce(n.client_phone, '')), trim(coalesce(n.client_email, '')), trim(coalesce(n.notes, '')), coalesce(n.lang, 'en'), 'confirmed')
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.add_booking(jsonb) from public, anon, authenticated;
grant execute on function public.add_booking(jsonb) to authenticated;

-- As before, except that the owner isn't told about bookings she added, and has time to undo them before the client hears.
create or replace function private.on_booking() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare
  by_owner boolean := private.is_owner();
  -- Leaves the owner time to press Undo.
  wait interval := case when by_owner then interval '20 seconds' else interval '0' end;
begin
  if private.minutes_until(new.date, new.start) <= 0 then return null; end if;
  if tg_op = 'INSERT' then
    perform private.queue_email(new, false, case new.status when 'confirmed' then 'confirmed' else 'received' end, wait);
    if not by_owner then perform private.queue_email(new, true, 'new'); end if;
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
