import { expect, it } from 'vitest';
import { people, personalData, privacyNotice, privacyReady } from './privacy';
import { seedSettings } from './seed';
import type { Booking } from './types';

const s = { ...seedSettings, address: 'Secret street 1', privacy: { name: 'Test Person', address: '1000 Budapest, Teszt utca 1.', email: 'p@example.com', keepMonths: 6 } };
const b = (id: string, name: string, email: string, phone: string, o = {}) => ({ id, ref: id, client: { name, email, phone }, start: 545, addOnNames: [], notes: 'n', photo: null, ...o }) as unknown as Booking;

it('says who, how long and never the private address, in both languages', () => {
  const [en, hu] = (['en', 'hu'] as const).map((l) => privacyNotice(s, l));
  expect(hu.sections).toHaveLength(en.sections.length);
  hu.sections.forEach((x, i) => expect([x.list?.length, x.text?.length], x.title).toEqual([en.sections[i].list?.length, en.sections[i].text?.length]));
  for (const t of [JSON.stringify(en), JSON.stringify(hu)]) { for (const part of ['Test Person', 'Teszt utca 1.', 'p@example.com', '6 ', 'naih.hu']) expect(t).toContain(part); expect(t).not.toMatch(/Secret|undefined/); }
  expect(privacyReady(s)).toBe(true);
  expect(privacyReady(seedSettings)).toBe(false);
});

it('finds everything about one person without mixing people up', () => {
  const all = [b('A1', 'Anna One', 'anna@x.hu', '+36 30 123 4567'), b('A2', 'Anna O.', 'ANNA@x.hu', ''), b('B1', 'Anna Two', '', '06 30 999 8888'), b('C1', 'Deleted client', '', '', { erasedAt: 'x' })];
  expect(people(all, 'anna').map((l) => l.map((x) => x.id))).toEqual([['A1', 'A2'], ['B1']]);
  expect(people(all, 'anna o.')[0]).toHaveLength(2);
  expect(people([b('N1', 'Eva', '', ''), b('N2', 'Eva', '', '')], 'eva')).toHaveLength(2);
  expect(people(all, '0630 123-4567')).toHaveLength(1);
  expect(people(all, 'deleted')).toEqual([]);
  expect(people(all, 'an')).toEqual([]);
  expect(JSON.parse(personalData(s, all.slice(0, 1))).bookings[0]).toMatchObject({ name: 'Anna One', start: '9:05', notes: 'n' });
});
