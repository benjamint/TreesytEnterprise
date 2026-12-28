import { describe, expect, it } from 'vitest';
import { addDays, canChange, dayState, depositFor, fromPrice, nextOpenings, nowIn, quote, startOfWeek, uniqueSlug, weekday } from './engine';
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
