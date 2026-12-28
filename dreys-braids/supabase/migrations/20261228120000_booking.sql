-- Drey's Braids: catalog, availability and bookings.
--
-- Clients never touch a table. They call the functions at the bottom, which work out prices and free
-- times here, so nothing sent by a browser is trusted. Only accounts in private.owners can use the tables.

create schema if not exists private;
revoke all on schema private from public;

-- ---- Who runs the studio ----

create table private.owners (user_id uuid primary key references auth.users (id) on delete cascade);

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.owners where user_id = (select auth.uid()));
$$;

-- ---- Tables ----

-- One row. `settings` and `availability` have the same shape as the types in src/lib/types.ts.
create table public.studio (
  id boolean primary key default true check (id),
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  availability jsonb not null check (jsonb_typeof(availability) = 'object')
);

create table public.categories (
  id text primary key,
  slug text not null unique,
  name text not null check (name <> ''),
  blurb text not null default '',
  hu jsonb,
  position int not null default 0
);

-- Extras: { name, price, minutes } on top of a style.
create table public.add_ons (
  id text primary key,
  name text not null check (name <> ''),
  price int not null check (price >= 0),
  minutes int not null check (minutes >= 0),
  hu jsonb,
  position int not null default 0
);

create table public.styles (
  id text primary key,
  slug text not null unique,
  name text not null check (name <> ''),
  category_id text not null references public.categories (id),
  summary text not null default '',
  description text not null default '',
  base_price int not null check (base_price >= 0),
  base_minutes int not null check (base_minutes > 0),
  sizes jsonb not null default '[]' check (jsonb_typeof(sizes) = 'array'),
  lengths jsonb not null default '[]' check (jsonb_typeof(lengths) = 'array'),
  add_on_ids text[] not null default '{}',
  hair_included boolean not null default true,
  hair_note text,
  prep text not null default '',
  photos text[] not null default '{}',
  pattern text not null,
  tone text not null,
  live boolean not null default false,
  featured boolean not null default false,
  hu jsonb,
  position int not null default 0
);
create index styles_category on public.styles (category_id);

-- Names and prices are copied when booking, so later catalog edits don't rewrite history.
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  style_id text references public.styles (id) on delete set null,
  style_name text not null,
  size_name text not null default '',
  length_name text not null default '',
  add_on_names text[] not null default '{}',
  hu jsonb,
  color text not null,
  price int not null check (price >= 0),
  deposit int not null check (deposit >= 0),
  minutes int not null check (minutes > 0),
  date date not null,
  start int not null check (start >= 0 and start < 1440),
  client_name text not null check (length(client_name) between 1 and 120),
  client_phone text not null check (length(client_phone) <= 40),
  client_email text not null check (length(client_email) <= 200),
  notes text not null default '' check (length(notes) <= 2000),
  photo text,
  lang text not null default 'en' check (lang in ('en', 'hu')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'no_show')),
  created_at timestamptz not null default now()
);
create index bookings_style on public.bookings (style_id);
create index bookings_held on public.bookings (date) where status in ('pending', 'confirmed');

-- ---- Access: the owner only ----

alter table private.owners enable row level security;
alter table public.studio enable row level security;
alter table public.categories enable row level security;
alter table public.add_ons enable row level security;
alter table public.styles enable row level security;
alter table public.bookings enable row level security;

create policy "owner" on public.studio for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner" on public.categories for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner" on public.add_ons for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner" on public.styles for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner" on public.bookings for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

revoke all on public.studio, public.categories, public.add_ons, public.styles, public.bookings from anon, authenticated;
grant select, insert, update, delete on public.studio, public.categories, public.add_ons, public.styles, public.bookings to authenticated;
grant usage on schema private to authenticated;
revoke all on function private.is_owner() from public;
grant execute on function private.is_owner() to authenticated;

-- ---- Rules shared by the functions below ----

/** The studio's wall clock. */
create function private.studio_now() returns timestamp
language sql stable security definer set search_path = '' as $$
  select now() at time zone (settings ->> 'timeZone') from public.studio;
$$;

/** Minutes from the studio's clock to an appointment. */
create function private.minutes_until(d date, start int) returns int
language sql stable security definer set search_path = '' as $$
  select (d - n::date) * 1440 + start - (extract(hour from n) * 60 + extract(minute from n))::int from (select private.studio_now() as n) x;
$$;

/** The same rules as dayState() in src/lib/engine.ts. Keep the two in step; src/lib/db.test.ts compares them. */
create function private.slot_free(d date, at int, mins int, ignore uuid default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  a jsonb := (select availability from public.studio);
  buffer int := (a ->> 'buffer')::int;
  windows jsonb;
begin
  if d - private.studio_now()::date not between 0 and (a ->> 'maxDaysAhead')::int then return false; end if;
  if private.minutes_until(d, at) < (a ->> 'minNoticeHours')::numeric * 60 then return false; end if;

  windows := coalesce(
    (select o -> 'windows' from jsonb_array_elements(a -> 'overrides') o where o ->> 'date' = d::text limit 1),
    a -> 'weekly' -> extract(dow from d)::int);
  if not exists (
    select 1 from jsonb_array_elements(windows) w
    where at >= (w ->> 'start')::int and at + mins <= (w ->> 'end')::int and (at - (w ->> 'start')::int) % (a ->> 'step')::int = 0
  ) then return false; end if;

  return not exists (
    select 1 from public.bookings b
    where b.date = d and b.status in ('pending', 'confirmed') and b.id is distinct from ignore
      and at < b.start + b.minutes + buffer and at + mins + buffer > b.start
  ) and (
    select count(*) from public.bookings b
    where b.date = d and b.status in ('pending', 'confirmed') and b.id is distinct from ignore
  ) < (a ->> 'maxPerDay')::int;
end $$;

/** What a client may see of their own booking. The address appears only once it is confirmed. */
create function private.client_view(b public.bookings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'ref', b.ref, 'styleId', coalesce(b.style_id, ''), 'styleName', b.style_name, 'sizeName', b.size_name, 'lengthName', b.length_name,
    'addOnNames', to_jsonb(b.add_on_names), 'hu', b.hu, 'color', b.color, 'price', b.price, 'deposit', b.deposit, 'minutes', b.minutes,
    'date', b.date, 'start', b.start, 'client', jsonb_build_object('name', b.client_name, 'phone', b.client_phone, 'email', b.client_email),
    'notes', b.notes, 'photo', null, 'lang', b.lang, 'status', b.status, 'createdAt', b.created_at,
    'address', case when b.status = 'confirmed' then (select settings ->> 'address' from public.studio) else '' end);
$$;

/** Eight characters without look-alikes. The reference is what lets a client open their booking, so it must be unguessable. */
create function private.new_ref() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', get_byte(r.b, i) % 31 + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as b) r, unnest(array[0, 1, 2, 3, 4, 5, 9, 10]) i;
$$;

/** Everything that takes a place in the calendar queues here, so two people can't take the same time. */
create function private.lock_calendar() returns void
language sql volatile set search_path = '' as $$ select pg_advisory_xact_lock(4711001); $$;

revoke all on all functions in schema private from public;
grant execute on function private.is_owner() to authenticated;

-- ---- What the public site can call ----

/** The whole public catalog in one call. Hidden styles, the address and private notes on days off stay out. */
create function public.catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', s.settings - 'address',
    'availability', s.availability || jsonb_build_object('overrides',
      coalesce((select jsonb_agg(o || '{"note": ""}') from jsonb_array_elements(s.availability -> 'overrides') o), '[]')),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.position, c.id) from public.categories c), '[]'),
    'addOns', coalesce((select jsonb_agg(to_jsonb(x) order by x.position, x.id) from public.add_ons x), '[]'),
    'styles', coalesce((select jsonb_agg(to_jsonb(y) order by y.position, y.id) from public.styles y where y.live), '[]'))
  from public.studio s;
$$;

/** Taken times only, with no names or styles. */
create function public.busy_times() returns table (id uuid, date date, start int, minutes int)
language sql stable security definer set search_path = '' as $$
  select b.id, b.date, b.start, b.minutes from public.bookings b
  where b.status in ('pending', 'confirmed') and b.date >= private.studio_now()::date;
$$;

/**
 * Books a time and returns the booking. Price, length and deposit are worked out here from the catalog.
 * Fails with 'taken' when the time isn't free and 'invalid' when the request makes no sense.
 */
create function public.create_booking(
  style_slug text, size_id text, length_id text, add_on_ids text[], color text, on_date date, start_at int,
  client_name text, client_phone text, client_email text, notes text default '', photo text default null, lang text default 'en'
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  st public.styles; s jsonb; size jsonb; len jsonb; x record; b public.bookings;
  total int; mins int; dep int; unit int;
begin
  select * into st from public.styles where slug = style_slug and live;
  if not found then raise exception 'invalid' using detail = 'style'; end if;
  select o into size from jsonb_array_elements(st.sizes) o where o ->> 'id' = size_id;
  select o into len from jsonb_array_elements(st.lengths) o where o ->> 'id' = length_id;
  if (size is null and st.sizes <> '[]') or (len is null and st.lengths <> '[]') then raise exception 'invalid' using detail = 'option'; end if;
  if create_booking.color is null or create_booking.color not in ('1B', '2', '4', '30', '27', '350', '99J', '613') then raise exception 'invalid' using detail = 'color'; end if;
  if trim(coalesce(create_booking.client_name, '')) = '' or length(trim(coalesce(create_booking.client_phone, ''))) < 5 then raise exception 'invalid' using detail = 'client'; end if;
  if create_booking.photo is not null and create_booking.photo !~ '^[0-9a-f-]{36}\.jpg$' then raise exception 'invalid' using detail = 'photo'; end if;

  select coalesce(sum(a.price), 0)::int as price, coalesce(sum(a.minutes), 0)::int as minutes,
    coalesce(array_agg(a.name order by a.position, a.id), '{}') as names,
    coalesce(jsonb_agg(coalesce(nullif(a.hu ->> 'name', ''), a.name) order by a.position, a.id), '[]') as hu_names
    into x from public.add_ons a where a.id = any (create_booking.add_on_ids) and a.id = any (st.add_on_ids);

  total := st.base_price + coalesce((size ->> 'price')::int, 0) + coalesce((len ->> 'price')::int, 0) + x.price;
  mins := st.base_minutes + coalesce((size ->> 'minutes')::int, 0) + coalesce((len ->> 'minutes')::int, 0) + x.minutes;

  select settings into s from public.studio;
  unit := case when s ->> 'currency' = 'HUF' then 100 else 1 end;
  dep := case s ->> 'depositType' when 'none' then 0 when 'fixed' then least(total, (s ->> 'depositValue')::numeric::int)
    else least(total, (round(total * (s ->> 'depositValue')::numeric / 100 / unit) * unit)::int) end;

  perform private.lock_calendar();
  if on_date is null or start_at is null or not private.slot_free(on_date, start_at, mins) then raise exception 'taken'; end if;

  insert into public.bookings (ref, style_id, style_name, size_name, length_name, add_on_names, hu, color, price, deposit, minutes, date, start,
    client_name, client_phone, client_email, notes, photo, lang, status)
  values (private.new_ref(), st.id, st.name, coalesce(size ->> 'name', ''), coalesce(len ->> 'name', ''), x.names,
    jsonb_build_object('styleName', coalesce(nullif(st.hu ->> 'name', ''), st.name),
      'sizeName', coalesce(nullif(size -> 'hu' ->> 'name', ''), size ->> 'name', ''),
      'lengthName', coalesce(nullif(len -> 'hu' ->> 'name', ''), len ->> 'name', ''), 'addOnNames', x.hu_names),
    create_booking.color, total, dep, mins, on_date, start_at,
    trim(create_booking.client_name), trim(create_booking.client_phone), trim(coalesce(create_booking.client_email, '')),
    trim(coalesce(create_booking.notes, '')), create_booking.photo, create_booking.lang,
    case when (s ->> 'autoConfirm')::boolean then 'confirmed' else 'pending' end)
  returning * into b;
  return private.client_view(b);
end $$;

/** Null when the reference is unknown. */
create function public.get_booking(booking_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.client_view(b) from public.bookings b where b.ref = upper(trim(booking_ref));
$$;

/** For the client: allowed until the notice period in Settings starts. */
create function public.cancel_booking(booking_ref text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare b public.bookings;
begin
  update public.bookings t set status = 'cancelled'
  where t.ref = upper(trim(booking_ref)) and t.status in ('pending', 'confirmed')
    and private.minutes_until(t.date, t.start) >= (select (settings ->> 'cancelNoticeHours')::numeric * 60 from public.studio)
  returning * into b;
  if not found then raise exception 'too_late'; end if;
  return private.client_view(b);
end $$;

create function public.reschedule_booking(booking_ref text, on_date date, start_at int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare b public.bookings; s jsonb;
begin
  perform private.lock_calendar();
  select settings into s from public.studio;
  select * into b from public.bookings t where t.ref = upper(trim(booking_ref)) and t.status in ('pending', 'confirmed') for update;
  if not found or private.minutes_until(b.date, b.start) < (s ->> 'cancelNoticeHours')::numeric * 60 then raise exception 'too_late'; end if;
  if on_date is null or start_at is null or not private.slot_free(on_date, start_at, b.minutes, b.id) then raise exception 'taken'; end if;
  update public.bookings t set date = on_date, start = start_at, status = case when (s ->> 'autoConfirm')::boolean then 'confirmed' else 'pending' end
  where t.id = b.id returning * into b;
  return private.client_view(b);
end $$;

/** For the owner: keeps the booking's status and ignores the client's notice period. */
create function public.move_booking(booking_id uuid, on_date date, start_at int) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare mins int;
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.lock_calendar();
  select minutes into mins from public.bookings where id = booking_id;
  if not found or on_date is null or start_at is null or not private.slot_free(on_date, start_at, mins, booking_id) then raise exception 'taken'; end if;
  update public.bookings set date = on_date, start = start_at where id = booking_id;
end $$;

revoke all on function public.catalog(), public.busy_times(), public.get_booking(text), public.cancel_booking(text),
  public.reschedule_booking(text, date, int), public.move_booking(uuid, date, int),
  public.create_booking(text, text, text, text[], text, date, int, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.catalog(), public.busy_times(), public.get_booking(text), public.cancel_booking(text),
  public.reschedule_booking(text, date, int),
  public.create_booking(text, text, text, text[], text, date, int, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.move_booking(uuid, date, int) to authenticated;

-- ---- Photos ----

-- Style photos are public. Inspiration photos sent by clients can be added by anyone but opened only by the owner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('styles', 'styles', true, 5242880, '{image/jpeg}'),
  ('inspiration', 'inspiration', false, 2097152, '{image/jpeg}');

create policy "dreys owner photos" on storage.objects for all to authenticated
  using (bucket_id in ('styles', 'inspiration') and (select private.is_owner()))
  with check (bucket_id in ('styles', 'inspiration') and (select private.is_owner()));
create policy "dreys client inspiration" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'inspiration' and name ~ '^[0-9a-f-]{36}\.jpg$');
