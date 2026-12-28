-- Keeps personal data only as long as the privacy notice (src/lib/privacy.ts) says. Change both together.

alter table public.bookings add column erased_at timestamptz;

/** Takes the person out of a booking. The style, price and date stay for the owner's own figures; a new reference cuts old links. */
create function private.erase(ids uuid[]) returns void
language sql volatile security definer set search_path = '' as $$
  delete from private.emails where booking_id = any (ids);
  update public.bookings set client_name = 'Deleted client', client_phone = '', client_email = '', notes = '', photo = null,
    ref = private.new_ref(), erased_at = now() where id = any (ids) and erased_at is null;
$$;

/** For a client who asks to be deleted. Appointments still to come have to be cancelled first. */
create function public.erase_clients(booking_ids uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.lock_calendar();
  if exists (select 1 from public.bookings b where b.id = any (booking_ids) and b.status in ('pending', 'confirmed')
    and private.minutes_until(b.date, b.start) + b.minutes > 0) then raise exception 'upcoming'; end if;
  perform private.erase(booking_ids);
end $$;

/** Runs every night. */
create function private.tidy() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := private.studio_now()::date;
  months int := (select least(60, greatest(1, coalesce((settings #>> '{privacy,keepMonths}')::numeric, 12)))::int from public.studio);
begin
  perform private.erase(array(select b.id from public.bookings b where b.erased_at is null and b.date < today - make_interval(months => months)));
  update public.bookings set photo = null where photo is not null and date < today - 30;
  delete from private.emails where created_at < now() - interval '30 days';
end $$;

/** Client photos no booking uses any more. The first day is left alone, because a photo arrives just before its booking. */
create function public.stale_photos() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'inspiration' and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.bookings b where b.photo = o.name) limit 500;
$$;

-- As before, but without contact details and notes: the page a reference opens doesn't show them, so it shouldn't receive them.
create or replace function private.client_view(b public.bookings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'ref', b.ref, 'styleId', coalesce(b.style_id, ''), 'styleName', b.style_name, 'sizeName', b.size_name, 'lengthName', b.length_name,
    'addOnNames', to_jsonb(b.add_on_names), 'hu', b.hu, 'color', b.color, 'price', b.price, 'deposit', b.deposit, 'minutes', b.minutes,
    'date', b.date, 'start', b.start, 'client', jsonb_build_object('name', '', 'phone', '', 'email', ''),
    'notes', '', 'photo', null, 'lang', b.lang, 'status', b.status, 'createdAt', b.created_at,
    'address', case when b.status = 'confirmed' then (select settings ->> 'address' from public.studio) else '' end);
$$;

revoke all on function private.erase(uuid[]), private.tidy() from public;
revoke all on function public.erase_clients(uuid[]), public.stale_photos() from public, anon, authenticated;
grant execute on function public.erase_clients(uuid[]) to authenticated;
grant execute on function public.stale_photos() to service_role;
