import { describe, expect, it } from 'vitest';
import { addDays, block, blockedOn, canChange, checkTime, dayState, depositFor, fromPrice, nextOpenings, isDayOff, nowIn, quote, startOfWeek, unblock, uniqueSlug, weekday } from './engine';
import { seedAddOns, seedAvailability, seedStyles } from './seed';
import type { Availability, Booking } from './types';

const MON = '2027-01-04';
const a: Availability = {
  weekly: [[], [{ start: 540, end: 1080 }], [{ start: 540, end: 720 }, { start: 780, end: 1080 }], [], [], [], []],
  overrides: [], step: 30, buffer: 30, minNoticeHours: 24, maxDaysAhead: 30, maxPerDay: 2,
};
const now = { date: '2027-01-02', minutes: 600 };
const booking = (o: Partial<Booking>): Booking => ({
  id: 'x', ref: 'X', styleId: 's', styleName: '', sizeName: '', lengthName: '', addOnNames: [], color: '1B', price: 0, deposit: 0,
  minutes: 120, date: MON, start: 540, client: { name: '', phone: '', email: '' }, notes: '', photo: null, status: 'confirmed', createdAt: '', ...o,
});
const day = (o: Partial<Parameters<typeof dayState>[0]> = {}) => dayState({ date: MON, minutes: 120, availability: a, bookings: [], now, ...o });

describe('slots', () => {
  it('ends the last slot exactly at closing', () => {
    const { slots } = day();
    expect(slots[0]).toBe(540);
    expect(slots.at(-1)).toBe(960);
  });
  it('keeps the buffer on both sides of a booking', () => {
    const { slots } = day({ bookings: [booking({ start: 720 })] });
    expect(slots).toEqual([540, 570, 870, 900, 930, 960]);
  });
  it('never spans a break between windows', () => {
    const { slots } = day({ date: addDays(MON, 1), minutes: 180 });
    expect(slots).toEqual([540, 780, 810, 840, 870, 900]);
  });
  it('pending holds the slot, cancelled frees it, own booking is ignored when rescheduling', () => {
    const full = (b: Booking, ignoreId?: string) => day({ bookings: [b], ignoreId }).slots.includes(540);
    expect(full(booking({ status: 'pending' }))).toBe(false);
    expect(full(booking({ status: 'cancelled' }))).toBe(true);
    expect(full(booking({}), 'x')).toBe(true);
  });
  it('honours notice across midnight', () => {
    const { slots } = day({ now: { date: '2027-01-03', minutes: 700 } });
    expect(slots[0]).toBe(720);
  });
  it('explains why a day has nothing', () => {
    expect(day({ date: addDays(MON, 2) }).reason).toBe('closed');
    expect(day({ minutes: 600 }).reason).toBe('too_long');
    expect(day({ date: '2027-01-01' }).reason).toBe('outside');
    expect(day({ date: '2027-03-01' }).reason).toBe('outside');
    expect(day({ now: { date: MON, minutes: 600 } }).reason).toBe('outside');
    expect(day({ bookings: [booking({}), booking({ id: 'y', start: 720 })] }).reason).toBe('full');
  });
  it('overrides beat the weekly hours, both ways', () => {
    const o = (windows: Availability['weekly'][number], date = MON) => day({ date, availability: { ...a, overrides: [{ date, windows, note: '' }] } });
    expect(o([]).reason).toBe('closed');
    expect(o([{ start: 600, end: 720 }], addDays(MON, 2)).slots).toEqual([600]);
  });
  it('finds the next openings in order', () => {
    expect(nextOpenings({ minutes: 120, availability: a, bookings: [], now }, 2)).toEqual([{ date: MON, start: 540 }, { date: '2027-01-05', start: 540 }]);
  });
});

describe('money and rules', () => {
  const s = { ...seedStyles[0], basePrice: 100, baseMinutes: 60, addOnIds: ['a'], sizes: [{ id: 'm', name: 'M', price: 0, minutes: 0 }, { id: 's', name: 'S', price: 40, minutes: 60 }], lengths: [{ id: 'l', name: 'L', price: 20, minutes: 30 }] };
  const adds = [{ id: 'a', name: 'A', price: 10, minutes: 15 }, { id: 'b', name: 'B', price: 99, minutes: 99 }];
  it('adds size, length and only the extras this style offers', () => {
    const q = quote(s, { sizeId: 's', lengthId: 'l', addOnIds: ['a', 'b'], color: '1B' }, adds);
    expect([q.price, q.minutes]).toEqual([170, 165]);
    expect(fromPrice(s)).toBe(120);
  });
  it('works out deposits', () => {
    expect(depositFor(170, { depositType: 'percent', depositValue: 25, currency: 'EUR' })).toBe(43);
    expect(depositFor(45_500, { depositType: 'percent', depositValue: 25, currency: 'HUF' })).toBe(11_400);
    expect(depositFor(30, { depositType: 'fixed', depositValue: 50, currency: 'EUR' })).toBe(30);
    expect(depositFor(30, { depositType: 'none', depositValue: 50, currency: 'EUR' })).toBe(0);
  });
  it('stops free changes inside the notice period', () => {
    expect(canChange(booking({}), now, 47)).toBe(true);
    expect(canChange(booking({}), now, 48)).toBe(false);
  });
  it('reads the studio clock, not the server clock', () => {
    expect(nowIn('America/New_York', new Date('2027-01-05T03:30:00Z'))).toEqual({ date: MON, minutes: 1350 });
    expect(nowIn('UTC', new Date('2027-01-05T00:05:00Z'))).toEqual({ date: '2027-01-05', minutes: 5 });
    expect(weekday(MON)).toBe(1);
  });
  it('starts weeks on Monday', () => {
    expect(startOfWeek(MON)).toBe(MON);
    expect(startOfWeek('2027-01-10')).toBe(MON);
  });
  it('makes unique slugs', () => expect(uniqueSlug('Boho Knotless!', ['boho-knotless'])).toBe('boho-knotless-2'));
  it('ships a sample catalog that can actually be booked', () => {
    const start = { date: MON, minutes: 0 };
    for (const st of seedStyles) {
      const biggest = quote(st, { sizeId: st.sizes.at(-1)!.id, lengthId: st.lengths.at(-1)!.id, addOnIds: st.addOnIds, color: '1B' }, seedAddOns);
      expect(nextOpenings({ minutes: biggest.minutes, availability: seedAvailability, bookings: [], now: start }, 1), st.name).toHaveLength(1);
    }
  });
});

describe('blocking', () => {
  const TUE = addDays(MON, 1);
  const cut = (hours: { start: number; end: number } | null, to = MON) => block(a, { from: MON, to, hours, note: 'Private' });
  it('closes whole days, including ones already closed each week', () => {
    const b = cut(null, addDays(MON, 3));
    expect(b.overrides).toHaveLength(4);
    for (let i = 0; i < 4; i++) { expect(isDayOff(addDays(MON, i), b)).toBe(true); expect(day({ availability: b, date: addDays(MON, i) }).slots).toEqual([]); }
    expect(unblock(b, MON, null).overrides).toHaveLength(3);
  });
  it('takes out hours and leaves the rest bookable', () => {
    const b = cut({ start: 720, end: 840 });
    expect(day({ availability: b }).slots).toEqual([540, 570, 600, 840, 870, 900, 930, 960]);
    expect(blockedOn(MON, b)).toEqual([{ start: 720, end: 840 }]);
    expect(unblock(b, MON, { start: 720, end: 840 })).toEqual(a);
  });
  it('keeps other blocks when one is opened, and respects breaks', () => {
    const two = block(block(a, { from: TUE, to: TUE, hours: { start: 540, end: 600 }, note: 'x' }), { from: TUE, to: TUE, hours: { start: 700, end: 800 }, note: '' });
    expect(blockedOn(TUE, two)).toEqual([{ start: 540, end: 600 }, { start: 700, end: 720 }, { start: 780, end: 800 }]);
    const one = unblock(two, TUE, { start: 540, end: 600 });
    expect(blockedOn(TUE, one)).toEqual([{ start: 700, end: 720 }, { start: 780, end: 800 }]);
    expect(one.overrides[0].note).toBe('x');
  });
  it('changes nothing outside open hours', () => expect(cut({ start: 60, end: 120 })).toEqual(a));
  it('shows nothing as blocked on special days with longer hours', () => expect(blockedOn(MON, { ...a, overrides: [{ date: MON, windows: [{ start: 480, end: 1200 }], note: '' }] })).toEqual([]));
});

describe('bookings the owner adds', () => {
  const now = { date: '2027-01-01', minutes: 600 };
  const other = { id: 'x', date: MON, start: 720, minutes: 120, status: 'confirmed' as const };
  const check = (start: number, minutes = 60, o: Partial<Parameters<typeof checkTime>[0]> = {}) => checkTime({ date: MON, start, minutes, availability: { ...a, buffer: 30, maxPerDay: 2 }, bookings: [other], now, ...o });
  it('refuses only overlaps and running past midnight', () => {
    expect(check(690).clash).toBe('x');
    expect(check(660)).toEqual({ clash: undefined, late: false, warnings: ['close'] });
    expect(check(1400).late).toBe(true);
    expect(check(720, 60, { bookings: [{ ...other, status: 'cancelled' }] }).clash).toBeUndefined();
  });
  it('warns about her own rules', () => {
    expect(check(570)).toEqual({ clash: undefined, late: false, warnings: [] });
    expect(check(1260).warnings).toEqual(['closed']);
    expect(check(570, 60, { availability: block({ ...a, maxPerDay: 1 }, { from: MON, to: MON, hours: { start: 540, end: 600 }, note: '' }) }).warnings).toEqual(['blocked', 'full']);
    expect(check(570, 60, { now: { date: MON, minutes: 575 } }).warnings).toEqual(['past']);
  });
});
