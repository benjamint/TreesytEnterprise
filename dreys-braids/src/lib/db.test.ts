import { execFile, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { seedSql } from '../../supabase/seed-sql';
import { addDays, dayState, depositFor, quote } from './engine';
import { seedAddOns, seedAvailability, seedSettings, seedStyles } from './seed';
import type { Booking } from './types';

it('seed.sql matches the sample catalog', () => expect(seedSql()).toMatchFileSnapshot('../../supabase/seed.sql'));

/**
 * Checks the database rules on a throwaway, EMPTY Postgres, never on Supabase:
 *   createdb dreys_test && TEST_DATABASE_URL=postgres:///dreys_test npx vitest run
 */
const url = process.env.TEST_DATABASE_URL;
const args = [url ?? '', '-qAtX', '-v', 'ON_ERROR_STOP=1'];
const sql = (query: string) => execFileSync('psql', args, { input: query, encoding: 'utf8', stdio: 'pipe' }).trim();
const OWNER = '11111111-1111-1111-1111-111111111111', STRANGER = '22222222-2222-2222-2222-222222222222';
const as = (role: 'anon' | 'authenticated', query: string, user = '') => sql(`set role ${role}; set request.jwt.claim.sub = '${user}'; ${query}`);
const fails = (run: () => string) => { try { run(); } catch (e) { return String((e as { stderr: string }).stderr); } return 'it worked'; };

type Args = Partial<{ slug: string; size: string; length: string; extras: string; date: string; start: number; name: string; phone: string; color: string }>;
const MON = '2027-01-04', THU = '2027-01-07';
const bookSql = (o: Args = {}) => `select public.create_booking('${o.slug ?? 'soft-locs'}', '${o.size ?? 'large'}', '${o.length ?? 'shoulder'}', '{${o.extras ?? ''}}', '${o.color ?? '4'}', '${o.date ?? THU}', ${o.start ?? 480}, '${o.name ?? 'Test'}', '${o.phone ?? '+36 1 555 0100'}', '')`;
const book = (o: Args = {}) => JSON.parse(as('anon', bookSql(o))) as Booking & { address: string };

describe.runIf(url)('database', () => {
  beforeAll(() => {
    for (const f of ['tests/stub.sql', 'migrations/20261228120000_booking.sql', 'seed.sql']) sql(readFileSync(new URL(`../../supabase/${f}`, import.meta.url), 'utf8'));
    sql(`insert into auth.users values ('${OWNER}'), ('${STRANGER}'); insert into private.owners values ('${OWNER}');
      create or replace function private.studio_now() returns timestamp language sql stable as $$ select timestamp '2027-01-02 10:00' $$;
      update public.studio set settings = settings || '{"address": "Secret street 1"}', availability = jsonb_set(availability, '{overrides}', '[{"date": "2027-02-02", "windows": [], "note": "Private reason"}]');
      update public.styles set live = false where slug = 'knotless-bob'`);
  });
  const reset = () => sql('delete from public.bookings');

  it('gives clients the catalog without anything private', () => {
    const text = as('anon', 'select public.catalog()');
    const c = JSON.parse(text);
    expect(c.styles).toHaveLength(seedStyles.length - 1);
    expect(c.styles[0].slug).toBe(seedStyles[0].slug);
    expect(c.availability.overrides).toEqual([{ date: '2027-02-02', windows: [], note: '' }]);
    expect(text).not.toMatch(/Secret|Private reason|knotless-bob/);
  });

  it('keeps every table closed to clients and to accounts that are not the owner', () => {
    reset(); book();
    for (const t of ['studio', 'categories', 'add_ons', 'styles', 'bookings']) {
      expect(fails(() => as('anon', `select * from public.${t}`)), t).toMatch(/permission denied/);
      expect(as('authenticated', `select count(*) from public.${t}`, STRANGER), t).toBe('0');
      expect(Number(as('authenticated', `select count(*) from public.${t}`, OWNER)), t).toBeGreaterThan(0);
    }
    expect(fails(() => as('authenticated', `insert into public.categories (id, slug, name) values ('x', 'x', 'x')`, STRANGER))).toMatch(/row-level security/);
    expect(as('authenticated', `update public.bookings set price = 1 returning 1`, STRANGER)).toBe('');
    expect(fails(() => as('authenticated', `insert into private.owners values ('${STRANGER}')`, STRANGER))).toMatch(/permission denied/);
    expect(fails(() => as('anon', `select private.studio_now()`))).toMatch(/permission denied/);
    expect(as('anon', 'select * from public.busy_times()').split('|').slice(1)).toEqual([THU, '480', '270']);
  });

  it('works out price, time, deposit and names itself', () => {
    reset();
    for (const s of seedStyles.filter((x) => x.slug !== 'knotless-bob')) {
      const size = s.sizes.at(-1)!, length = s.lengths[0];
      const mine = quote(s, { sizeId: size.id, lengthId: length.id, addOnIds: s.addOnIds.slice(0, 2), color: '4' }, seedAddOns);
      const b = book({ slug: s.slug, size: size.id, length: length.id, extras: [...s.addOnIds.slice(0, 2), 'made-up'].join() });
      expect([b.price, b.minutes, b.deposit, b.addOnNames], s.slug).toEqual([mine.price, mine.minutes, depositFor(mine.price, seedSettings), mine.extras.map((x) => x.name)]);
      expect(b.hu).toEqual({ styleName: s.hu!.name, sizeName: size.hu!.name, lengthName: length.hu!.name, addOnNames: mine.extras.map((x) => x.hu!.name) });
      expect(b.ref).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
      reset();
    }
  });

  it('refuses nonsense, hidden styles and taken times', () => {
    reset();
    for (const o of [{ slug: 'knotless-bob' }, { slug: 'nope' }, { size: 'giant' }, { color: 'red' }, { name: ' ' }, { phone: '1' }]) expect(fails(() => as('anon', bookSql(o))), JSON.stringify(o)).toMatch(/invalid/);
    expect(fails(() => as('anon', bookSql({ date: '2020-01-01' })))).toMatch(/taken/);
    book();
    expect(fails(() => as('anon', bookSql()))).toMatch(/taken/);
  });

  it('agrees with the calendar the client sees', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const now = { date: '2027-01-02', minutes: 600 };
    let open = 0;
    for (let round = 0; round < 25; round++) {
      reset();
      const step = [15, 30, 60][rnd(3)];
      const availability = { ...seedAvailability, step, buffer: rnd(3) * 15, minNoticeHours: rnd(80), maxDaysAhead: 5 + rnd(8), maxPerDay: 1 + rnd(3),
        weekly: seedAvailability.weekly.map(() => (rnd(5) ? [{ start: 480 + rnd(4) * 20, end: 760 }, { start: 800, end: 1100 + rnd(5) * 30 }].slice(rnd(2)) : [])),
        overrides: [{ date: THU, windows: rnd(2) ? [] : [{ start: 600, end: 900 }], note: '' }] };
      const bookings = Array.from({ length: 6 }, (_, i) => ({
        id: `00000000-0000-0000-0000-00000000000${i}`, date: addDays(MON, rnd(7) - 2), start: 480 + rnd(20) * 30, minutes: 60 + rnd(5) * 30, status: ['pending', 'confirmed', 'cancelled', 'completed'][rnd(4)],
      })) as Booking[];
      sql(`update public.studio set availability = '${JSON.stringify(availability)}';
        insert into public.bookings (id, ref, style_name, color, price, deposit, minutes, date, start, client_name, client_phone, client_email, status) values
        ${bookings.map((b) => `('${b.id}', '${b.id.slice(-8)}', 's', '4', 0, 0, ${b.minutes}, '${b.date}', ${b.start}, 'c', '', '', '${b.status}')`).join()}`);
      const minutes = 60 + rnd(8) * 30, ignoreId = rnd(2) ? bookings[0].id : undefined;
      const theirs = sql(`select d::date || ' ' || t from generate_series(date '2027-01-01', '2027-01-18', interval '1 day') d, generate_series(0, 1435, 5) t
        where private.slot_free(d::date, t, ${minutes}, ${ignoreId ? `'${ignoreId}'` : 'null'}) order by d, t`).split('\n').filter(Boolean);
      const mine = Array.from({ length: 18 }, (_, i) => addDays('2027-01-01', i)).flatMap((date) => dayState({ date, minutes, availability, bookings, now, ignoreId }).slots.map((t) => `${date} ${t}`));
      expect(theirs, `round ${round}`).toEqual(mine);
      open += mine.length;
    }
    expect(open).toBeGreaterThan(500);
    sql(`update public.studio set availability = '${JSON.stringify(seedAvailability)}'`);
  }, 60_000);

  it('gives one time to one person when many ask at once', async () => {
    reset();
    const tries = await Promise.all(Array.from({ length: 12 }, () => new Promise<boolean>((done) => {
      execFile('psql', [...args, '-c', bookSql()], (e) => done(!e));
    })));
    expect(tries.filter(Boolean)).toHaveLength(1);
    expect(sql('select count(*) from public.bookings')).toBe('1');
  });

  it('lets clients open, move and cancel only with their reference, and only in time', () => {
    reset();
    const b = book();
    const open = (ref: string) => as('anon', `select public.get_booking('${ref}')`);
    expect(open('AAAAAAAA')).toBe('');
    expect(JSON.parse(open(b.ref.toLowerCase())).address).toBe('');
    as('authenticated', `update public.bookings set status = 'confirmed'`, OWNER);
    expect(JSON.parse(open(b.ref)).address).toBe('Secret street 1');
    const moved = JSON.parse(as('anon', `select public.reschedule_booking('${b.ref}', '${THU}', 510)`));
    expect([moved.start, moved.status]).toEqual([510, 'pending']);
    expect(JSON.parse(as('anon', `select public.cancel_booking('${b.ref}')`)).status).toBe('cancelled');
    expect(fails(() => as('anon', `select public.cancel_booking('${b.ref}')`))).toMatch(/too_late/);
    const soon = book();
    sql(`update public.bookings set date = '2027-01-04', start = 599 where ref = '${soon.ref}'`); // one minute inside 48 hours
    for (const f of [`cancel_booking('${soon.ref}')`, `reschedule_booking('${soon.ref}', '${THU}', 510)`]) expect(fails(() => as('anon', `select public.${f}`))).toMatch(/too_late/);
  });

  it('lets only the owner move any booking', () => {
    reset();
    const b = book();
    const move = `select public.move_booking('${b.id}', '${THU}', 540)`;
    expect(fails(() => as('anon', move))).toMatch(/permission denied/);
    expect(fails(() => as('authenticated', move, STRANGER))).toMatch(/not allowed/);
    as('authenticated', move, OWNER);
    expect(sql('select start, status from public.bookings')).toBe('540|pending');
  });

  it('guards photos', () => {
    const add = (bucket: string, name: string) => `insert into storage.objects (bucket_id, name) values ('${bucket}', '${name}')`;
    as('anon', add('inspiration', `${OWNER}.jpg`));
    expect(as('anon', 'select count(*) from storage.objects')).toBe('0');
    expect(as('authenticated', 'select count(*) from storage.objects', OWNER)).toBe('1');
    for (const [b, n] of [['styles', `${OWNER}.jpg`], ['inspiration', 'x.html']]) expect(fails(() => as('anon', add(b, n)))).toMatch(/row-level security/);
    as('authenticated', add('styles', 'cover.jpg'), OWNER);
  });
});
