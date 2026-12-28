import type { Availability, Option, Selection, Settings, Style, Taken, Window } from './types';

// ---- Dates: plain YYYY-MM-DD strings, so nothing shifts when the client is in another time zone ----

const DAY = 86_400_000;
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, n: number) => new Date(toUtc(date) + n * DAY).toISOString().slice(0, 10);
export const weekday = (date: string) => new Date(toUtc(date)).getUTCDay();
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY);
/** Weeks start on Monday. */
export const startOfWeek = (date: string) => addDays(date, -((weekday(date) + 6) % 7));

export type Now = { date: string; minutes: number };

/** The current date and time on the studio's wall clock. */
export function nowIn(timeZone: string, at = new Date()): Now {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(at).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

// ---- Price and time ----

const pick = (list: Option[], id: string) => list.find((o) => o.id === id) ?? list[0];
const lowest = (list: Option[], key: 'price' | 'minutes') => (list.length ? Math.min(...list.map((o) => o[key])) : 0);

export const fromPrice = (s: Style) => s.basePrice + lowest(s.sizes, 'price') + lowest(s.lengths, 'price');
export const fromMinutes = (s: Style) => s.baseMinutes + lowest(s.sizes, 'minutes') + lowest(s.lengths, 'minutes');

export function quote(style: Style, sel: Selection, addOns: Option[]) {
  const size = pick(style.sizes, sel.sizeId);
  const length = pick(style.lengths, sel.lengthId);
  const extras = addOns.filter((a) => style.addOnIds.includes(a.id) && sel.addOnIds.includes(a.id));
  const parts = [size, length, ...extras].filter((o): o is Option => Boolean(o));
  return {
    size, length, extras,
    price: parts.reduce((n, o) => n + o.price, style.basePrice),
    minutes: parts.reduce((n, o) => n + o.minutes, style.baseMinutes),
  };
}

export function depositFor(price: number, s: Pick<Settings, 'depositType' | 'depositValue' | 'currency'>) {
  if (s.depositType === 'none') return 0;
  if (s.depositType === 'fixed') return Math.min(price, s.depositValue);
  // Forint amounts are large, so keep deposits to round hundreds.
  const unit = s.currency === 'HUF' ? 100 : 1;
  return Math.min(price, Math.round((price * s.depositValue) / 100 / unit) * unit);
}

// ---- Availability ----

/** Bookings that hold a place in the calendar. A pending request holds its slot until it is declined. */
export const holdsSlot = (b: Pick<Taken, 'status'>) => b.status === 'pending' || b.status === 'confirmed';

export function windowsFor(date: string, a: Availability): Window[] {
  return a.overrides.find((o) => o.date === date)?.windows ?? a.weekly[weekday(date)] ?? [];
}

// ---- Blocked time: kept as that date's own hours, so clients and the database already respect it ----

const minus = (list: Window[], start: number, end: number) =>
  list.flatMap((w) => (end <= w.start || start >= w.end ? [w] : [{ start: w.start, end: start }, { start: end, end: w.end }].filter((x) => x.end > x.start)));
const sameHours = (a: Window[], b: Window[]) => JSON.stringify(a.map((w) => [w.start, w.end])) === JSON.stringify(b.map((w) => [w.start, w.end]));

/** True when the whole date was closed by hand, not just by the weekly hours. */
export const isDayOff = (date: string, a: Availability) => a.overrides.some((o) => o.date === date && !o.windows.length);

/** The parts of the weekly hours that were taken out on this date. */
export const blockedOn = (date: string, a: Availability): Window[] =>
  windowsFor(date, a).reduce((left, w) => minus(left, w.start, w.end), a.weekly[weekday(date)] ?? []);

/** Blocks every date from `from` to `to`: whole days, or only `hours` on each of them. */
export function block(a: Availability, { from, to, hours, note }: { from: string; to: string; hours: Window | null; note: string }): Availability {
  const overrides = [...a.overrides];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const before = windowsFor(date, a), windows = hours ? minus(before, hours.start, hours.end) : [];
    if (hours && sameHours(before, windows)) continue;
    const i = overrides.findIndex((o) => o.date === date);
    const next = { date, windows, note: note || overrides[i]?.note || '' };
    if (i < 0) overrides.push(next); else overrides[i] = next;
  }
  return { ...a, overrides };
}

/** Opens blocked hours again. With no `hours`, the date goes back to its weekly hours. */
export function unblock(a: Availability, date: string, hours: Window | null): Availability {
  const others = a.overrides.filter((o) => o.date !== date), old = a.overrides.find((o) => o.date === date);
  if (!old || !hours) return { ...a, overrides: others };
  const windows: Window[] = [];
  for (const w of [...old.windows, hours].sort((x, y) => x.start - y.start)) {
    const last = windows.at(-1);
    if (last && w.start <= last.end) windows[windows.length - 1] = { start: last.start, end: Math.max(last.end, w.end) };
    else windows.push(w);
  }
  return { ...a, overrides: sameHours(windows, a.weekly[weekday(date)] ?? []) ? others : [...others, { ...old, windows }] };
}

type SlotQuery = { date: string; minutes: number; availability: Availability; bookings: Taken[]; now: Now; ignoreId?: string };

export type DayState = { slots: number[]; reason: 'open' | 'closed' | 'full' | 'too_long' | 'outside' };

/** Every start time that leaves room for the whole appointment. */
export function dayState({ date, minutes, availability: a, bookings, now, ignoreId }: SlotQuery): DayState {
  const ahead = daysBetween(now.date, date);
  if (ahead < 0 || ahead > a.maxDaysAhead) return { slots: [], reason: 'outside' };

  const windows = windowsFor(date, a);
  if (!windows.length) return { slots: [], reason: 'closed' };
  if (!windows.some((w) => w.end - w.start >= minutes)) return { slots: [], reason: 'too_long' };

  const taken = bookings.filter((b) => b.date === date && b.id !== ignoreId && holdsSlot(b));
  if (taken.length >= a.maxPerDay) return { slots: [], reason: 'full' };

  const earliest = now.minutes + a.minNoticeHours * 60 - ahead * 1440;
  const free: number[] = [];
  let onlyNotice = true;
  for (const w of windows) {
    for (let t = w.start; t + minutes <= w.end; t += a.step) {
      const clash = taken.some((b) => t < b.start + b.minutes + a.buffer && t + minutes + a.buffer > b.start);
      if (clash) onlyNotice = false;
      else if (t >= earliest) free.push(t);
    }
  }
  if (free.length) return { slots: free.sort((x, y) => x - y), reason: 'open' };
  return { slots: [], reason: onlyNotice ? 'outside' : 'full' };
}

export type TimeWarning = 'past' | 'blocked' | 'closed' | 'close' | 'full';

/**
 * For bookings the owner adds herself. Only an overlap (`clash`, the other booking's id) or running past midnight (`late`)
 * is refused, the same as add_booking() in the database; her own rules only give warnings.
 */
export function checkTime({ date, start, minutes, availability: a, bookings, now }: SlotQuery & { start: number }): { clash?: string; late: boolean; warnings: TimeWarning[] } {
  const end = start + minutes, that = bookings.filter((b) => b.date === date && holdsSlot(b));
  const hits = (gap: number) => that.find((b) => start < b.start + b.minutes + gap && end + gap > b.start);
  const warnings: TimeWarning[] = [];
  if (date === now.date && start <= now.minutes) warnings.push('past');
  if (!windowsFor(date, a).some((w) => start >= w.start && end <= w.end)) warnings.push(isDayOff(date, a) || blockedOn(date, a).some((w) => start < w.end && end > w.start) ? 'blocked' : 'closed');
  if (hits(a.buffer)) warnings.push('close');
  if (that.length >= a.maxPerDay) warnings.push('full');
  return { clash: hits(0)?.id, late: end > 1440, warnings };
}

export function nextOpenings(q: Omit<SlotQuery, 'date'>, count: number): { date: string; start: number }[] {
  const found: { date: string; start: number }[] = [];
  for (let i = 0; i <= q.availability.maxDaysAhead && found.length < count; i++) {
    const date = addDays(q.now.date, i);
    const [start] = dayState({ ...q, date }).slots;
    if (start !== undefined) found.push({ date, start });
  }
  return found;
}

/** The longest single stretch in a normal week; a style longer than this can never be booked. */
export const longestWindow = (a: Availability) => Math.max(0, ...a.weekly.flat().map((w) => w.end - w.start));

/** Free cancellation or rescheduling is still possible. */
export function canChange(b: Taken, now: Now, noticeHours: number) {
  return holdsSlot(b) && daysBetween(now.date, b.date) * 1440 + b.start - now.minutes >= noticeHours * 60;
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function uniqueSlug(name: string, taken: string[]) {
  const base = slugify(name) || 'style';
  let slug = base;
  for (let i = 2; taken.includes(slug); i++) slug = `${base}-${i}`;
  return slug;
}
