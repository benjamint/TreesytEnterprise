import { execFile, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { seedSql } from '../../supabase/seed-sql';
import { render, type Email, type Kind } from '../../supabase/functions/emails/render';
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
    for (const f of ['tests/stub.sql', 'migrations/20261228120000_booking.sql', 'migrations/20261228140000_emails.sql', 'migrations/20261228160000_manual_bookings.sql', 'migrations/20261228170000_privacy.sql', 'seed.sql']) sql(readFileSync(new URL(`../../supabase/${f}`, import.meta.url), 'utf8'));
    sql(`insert into auth.users values ('${OWNER}', 'owner@example.com'), ('${STRANGER}', 'stranger@example.com'); insert into private.owners values ('${OWNER}');
      create or replace function private.studio_now() returns timestamp language sql stable as $$ select timestamp '2027-01-02 10:00' $$;
      update public.studio set settings = settings || '{"address": "Secret street 1"}', availability = jsonb_set(availability, '{overrides}', '[{"date": "2027-02-02", "windows": [], "note": "Private reason"}]');
      update public.styles set live = false where slug = 'knotless-bob'`);
  });
  const reset = () => sql('delete from public.bookings; delete from private.emails');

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
        overrides: [{ date: THU, windows: rnd(3) ? (rnd(2) ? [{ start: 480, end: 690 }, { start: 780, end: 1200 }] : [{ start: 600, end: 900 }]) : [], note: '' }] };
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

  it('lets the owner delete a client, but not before an appointment', () => {
    reset();
    const b = withEmail(), erase = `select public.erase_clients('{${b.id}}')`;
    expect(b.client).toEqual({ name: '', phone: '', email: '' });
    expect(fails(() => as('anon', erase))).toMatch(/permission denied/);
    expect(fails(() => as('authenticated', erase, STRANGER))).toMatch(/not allowed/);
    expect(fails(() => as('authenticated', erase, OWNER))).toMatch(/upcoming/);
    as('authenticated', `update public.bookings set status = 'cancelled', notes = 'Private'`, OWNER);
    as('authenticated', erase, OWNER);
    expect(sql(`select client_name, client_phone, client_email, notes, price > 0, ref <> '${b.ref}', erased_at is not null from public.bookings`)).toBe('Deleted client||||t|t|t');
    expect(sql('select count(*) from private.emails')).toBe('0');
    expect(as('anon', `select public.get_booking('${b.ref}')`)).toBe('');
  });

  it('deletes old details and photos every night, and nothing newer', () => {
    reset(); sql('delete from storage.objects');
    const add = (ref: string, date: string) => sql(`insert into public.bookings (ref, style_name, color, price, deposit, minutes, date, start, client_name, client_phone, client_email, photo, status) values ('${ref}', 'x', '4', 1, 0, 60, '${date}', 600, '${ref}', '1', '', '${ref}.jpg', 'completed')`);
    add('OLD', '2026-01-01'); add('EDGE', '2026-01-02'); add('PHOTO', '2026-12-02'); add('NEW', '2026-12-03');
    sql(`insert into storage.objects (bucket_id, name, created_at) select 'inspiration', n || '.jpg', now() - interval '2 days' from unnest('{OLD,EDGE,PHOTO,NEW,LOST}'::text[]) n; insert into storage.objects (bucket_id, name) values ('inspiration', 'JUSTNOW.jpg'), ('styles', 'cover.jpg')`);
    sql('select private.tidy()');
    expect(sql('select client_name, photo is null from public.bookings order by date')).toBe('Deleted client|t\nEDGE|t\nPHOTO|t\nNEW|f');
    expect(sql('select stale_photos from public.stale_photos() order by 1').split('\n')).toEqual(['EDGE.jpg', 'LOST.jpg', 'OLD.jpg', 'PHOTO.jpg']);
    for (const r of ['anon', 'authenticated'] as const) expect(fails(() => as(r, 'select public.stale_photos()', OWNER))).toMatch(/permission denied/);
    sql(`update public.studio set settings = settings || '{"privacy": {"keepMonths": 6}}'`); add('SEVEN', '2026-06-01');
    sql('select private.tidy()');
    expect(sql(`select client_name from public.bookings where date = '2026-06-01'`)).toBe('Deleted client');
    sql(`update public.studio set settings = settings - 'privacy'; delete from storage.objects`);
  });

  it('guards photos', () => {
    const add = (bucket: string, name: string) => `insert into storage.objects (bucket_id, name) values ('${bucket}', '${name}')`;
    as('anon', add('inspiration', `${OWNER}.jpg`));
    expect(as('anon', 'select count(*) from storage.objects')).toBe('0');
    expect(as('authenticated', 'select count(*) from storage.objects', OWNER)).toBe('1');
    for (const [b, n] of [['styles', `${OWNER}.jpg`], ['inspiration', 'x.html']]) expect(fails(() => as('anon', add(b, n)))).toMatch(/row-level security/);
    as('authenticated', add('styles', 'cover.jpg'), OWNER);
  });

  const withEmail = (o: Args = {}, email = 'client@example.com', lang = 'en') => JSON.parse(as('anon', bookSql(o).replace(/, ''\)$/, `, '${email}', lang => '${lang}')`))) as Booking;
  const claim = () => JSON.parse(sql('set role service_role; select public.claim_emails()')) as Email[];
  const done = (list: Email[]) => list.forEach((e) => sql(`select public.finish_email('${e.id}')`));
  const kinds = (list: Email[]) => list.map((e) => `${e.kind}>${e.to.join()}`).sort();
  const later = () => sql(`update private.emails set send_after = now() where sent_at is null`);

  it('emails the client and the owner about each change, once', () => {
    reset();
    const b = withEmail({}, 'Client@example.com', 'hu');
    const first = claim();
    expect(kinds(first)).toEqual(['new>owner@example.com', 'received>Client@example.com']);
    const mine = first.find((e) => e.kind === 'received')!;
    expect([mine.lang, mine.address, mine.client, mine.names.sizeName]).toEqual(['hu', '', null, 'Nagy']);
    expect(first.find((e) => e.kind === 'new')).toMatchObject({ lang: 'en', replyTo: 'Client@example.com', names: { sizeName: 'Large' } });
    expect(claim(), 'already claimed').toEqual([]);
    done(first); later();
    expect(claim(), 'already sent').toEqual([]);

    // Confirming waits a moment, and undoing it in time sends nothing.
    const set = (status: string) => as('authenticated', `update public.bookings set status = '${status}'`, OWNER);
    set('confirmed'); expect(claim()).toEqual([]);
    set('pending'); later(); expect(claim()).toEqual([]);
    set('confirmed'); later();
    const yes = claim(); done(yes);
    expect(kinds(yes)).toEqual(['confirmed>Client@example.com']);
    expect(yes[0].address).toBe('Secret street 1');

    as('authenticated', `select public.move_booking('${b.id}', '${THU}', 540)`, OWNER); later();
    const moved = claim(); done(moved); expect(kinds(moved)).toEqual(['moved>Client@example.com']);
    as('anon', `select public.reschedule_booking('${b.ref}', '${THU}', 600)`);
    const again = claim(); done(again); expect(kinds(again)).toEqual(['client_moved>owner@example.com', 'moved>Client@example.com']);
    as('anon', `select public.cancel_booking('${b.ref}')`);
    expect(kinds(claim())).toEqual(['cancelled>Client@example.com', 'client_cancelled>owner@example.com']);
  });

  const addSql = (o: Record<string, unknown> = {}) => `select public.add_booking('${JSON.stringify({ style_id: 'soft-locs', style_name: 'Soft locs', color: '4', price: 50000, deposit: 0, minutes: 240, date: THU, start: 1200, client_name: ' Phone Client ', lang: 'hu', status: 'cancelled', ref: 'MINE', ...o })}')`;

  it('lets only the owner add bookings, at any time that is not taken', () => {
    reset();
    expect(fails(() => as('anon', addSql()))).toMatch(/permission denied/);
    expect(fails(() => as('authenticated', addSql(), STRANGER))).toMatch(/not allowed/);
    // Evening, outside the open hours, with neither phone nor email.
    as('authenticated', addSql(), OWNER);
    expect(sql(`select client_name, client_phone, client_email, status, price, ref ~ '^[A-HJ-NP-Z2-9]{8}$' from public.bookings`)).toBe('Phone Client|||confirmed|50000|t');
    expect(claim(), 'nobody to tell').toEqual([]);
    for (const start of [961, 1200, 1199]) expect(fails(() => as('authenticated', addSql({ start }), OWNER)), String(start)).toMatch(/taken/);
    as('authenticated', addSql({ start: 960 }), OWNER);
    for (const o of [{ date: '2027-01-01' }, { start: 1201 }, { client_name: ' ' }, { date: null }]) expect(fails(() => as('authenticated', addSql({ date: '2027-01-08', ...o }), OWNER)), JSON.stringify(o)).toMatch(/invalid/);
    expect(fails(() => as('anon', bookSql({ start: 780 }))), 'clients see it as taken').toMatch(/taken/);
  });

  it('emails only the client about a booking the owner added, unless it is undone', () => {
    reset();
    const id = as('authenticated', addSql({ client_email: 'client@example.com' }), OWNER);
    expect(claim(), 'time to undo').toEqual([]);
    as('authenticated', `delete from public.bookings where id = '${id}'`, OWNER); later();
    expect(claim()).toEqual([]);
    as('authenticated', addSql({ client_email: 'client@example.com' }), OWNER); later();
    const list = claim();
    expect(kinds(list)).toEqual(['confirmed>client@example.com']);
    expect(list[0]).toMatchObject({ lang: 'hu', address: 'Secret street 1' });
  });

  it('reminds confirmed clients the day before, once for each time', () => {
    reset(); withEmail();
    sql(`update public.bookings set status = 'confirmed', date = '2027-01-03', start = 540; delete from private.emails`);
    const remind = () => { sql('select private.queue_reminders()'); return kinds(claim()); };
    expect(remind()).toEqual(['reminder>client@example.com']);
    expect(remind()).toEqual([]);
    sql(`update public.bookings set start = 630; delete from private.emails where kind <> 'reminder'; update private.emails set sent_at = now() - interval '13 hours'`);
    expect(remind()).toEqual([]);
    sql(`update public.bookings set start = 570; delete from private.emails where kind <> 'reminder'`);
    expect(remind()).toEqual(['reminder>client@example.com']);
    for (const other of [`date = '2027-01-04'`, `status = 'pending'`, `date = '2027-01-02', start = 660`]) {
      reset(); withEmail(); sql(`update public.bookings set status = 'confirmed', date = '2027-01-03', start = 540; update public.bookings set ${other}; delete from private.emails`);
      expect(remind(), other).toEqual([]);
    }
  });

  it('keeps emails closed to visitors, skips bad addresses and stops floods', () => {
    reset(); withEmail({}, 'nonsense');
    expect(kinds(claim())).toEqual(['new>owner@example.com']);
    for (const f of ['public.claim_emails()', `public.finish_email('${OWNER}')`]) for (const r of ['anon', 'authenticated'] as const) expect(fails(() => as(r, `select ${f}`, OWNER))).toMatch(/permission denied/);
    reset();
    for (let i = 0; i < 12; i++) { const b = withEmail(); done(claim()); as('anon', `select public.cancel_booking('${b.ref}')`); done(claim()); }
    expect(sql(`select count(*) from private.emails where sent_at is not null and not to_owner`)).toBe('10');
  });
});

describe('email wording', () => {
  const base: Email = { id: '1', kind: 'received', to: ['a@example.com'], replyTo: null, studio: "Drey's Braids", currency: 'HUF', depositNote: 'Pay later.', lang: 'en', status: 'pending', ref: 'ABCD2345', names: { styleName: 'Soft locs', sizeName: 'Large', lengthName: 'Waist', addOnNames: ['Beads'] }, date: '2027-01-07', start: 480, minutes: 330, price: 91500, deposit: 22900, notice: 48, address: '', client: null };
  it('links each client email to the right page and language', () => {
    for (const kind of ['received', 'confirmed', 'moved', 'reminder', 'cancelled'] as Kind[]) for (const lang of ['en', 'hu'] as const) {
      const m = render({ ...base, kind, lang, status: kind === 'cancelled' ? 'cancelled' : kind === 'received' ? 'pending' : 'confirmed' }, 'https://x.hu');
      expect(m.html).toContain(`https://x.hu${lang === 'hu' ? '/hu' : ''}/${kind === 'cancelled' ? 'styles' : 'booking/ABCD2345'}"`);
      expect(m.text).toContain(`https://x.hu${lang === 'hu' ? '/hu' : ''}/privacy`);
      expect(m.subject + m.text).not.toMatch(/undefined|null/);
    }
    expect(render(base, '').text).toMatch(/Thursday 7 January, 8:00[\s\S]*91\s500\sFt[\s\S]*22\s900\sFt[\s\S]*until 48 hours/);
  });
  it('escapes what clients type', () => {
    const m = render({ ...base, kind: 'new', client: { name: '<b>Eve</b>\nBcc: x', phone: '1', email: 'e@x.hu', color: '4', notes: '<script>', photo: true } }, '');
    expect(m.html).not.toMatch(/<script>|<b>Eve/);
    expect(m.subject).not.toContain('\n');
  });
});
