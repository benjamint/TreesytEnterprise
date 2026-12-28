export const HAIR: Record<string, { name: string; base: string; light: string; dark: string; bg: string }> = {
  '1B': { name: 'Off black', base: '#2b2224', light: '#6b5a5c', dark: '#0f0a0b', bg: '#e9d5cf' },
  '2': { name: 'Darkest brown', base: '#3b2820', light: '#7d5b4a', dark: '#190f0b', bg: '#dfe3d3' },
  '4': { name: 'Chocolate', base: '#573624', light: '#9c6d50', dark: '#29160d', bg: '#f0d9b8' },
  '30': { name: 'Auburn', base: '#8a4526', light: '#cf8155', dark: '#451d0d', bg: '#cfdcdf' },
  '27': { name: 'Honey', base: '#c08340', light: '#eec283', dark: '#74471a', bg: '#7d1a3b' },
  '350': { name: 'Copper', base: '#c2511f', light: '#f29458', dark: '#6b2509', bg: '#f3dcd3' },
  '99J': { name: 'Burgundy', base: '#75152f', light: '#bd4a68', dark: '#360612', bg: '#f1ccd0' },
  '613': { name: 'Blonde', base: '#dcbb7d', light: '#f8e6bd', dark: '#99753a', bg: '#4b2a36' },
};

/** Darkest to lightest; object keys like '2' would otherwise jump to the front. */
export const HAIR_CODES = ['1B', '2', '4', '30', '350', '27', '613', '99J'] as const;

export function money(n: number, currency: string) {
  return new Intl.NumberFormat(currency === 'HUF' ? 'hu-HU' : 'en-GB', {
    style: 'currency', currency, useGrouping: 'always', currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2,
  }).format(n);
}

type Lang = 'en' | 'hu';

export function duration(m: number, lang: Lang = 'en') {
  const [hr, min] = lang === 'hu' ? ['óra', 'perc'] : ['hr', 'min'];
  const h = Math.floor(m / 60), r = m % 60;
  return [h && `${h} ${hr}`, (r || !h) && `${r} ${min}`].filter(Boolean).join(' ');
}

/** 24-hour clock. */
export function time(m: number) {
  return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`;
}

export function day(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }, lang: Lang = 'en') {
  // Hungarian one-letter weekdays are hard to read, so spell them out.
  if (lang === 'hu' && opts.weekday) opts = { ...opts, weekday: 'long' };
  return new Intl.DateTimeFormat(lang === 'hu' ? 'hu-HU' : 'en-GB', { ...opts, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}
export const longDay = (date: string, lang: Lang = 'en') => day(date, { weekday: 'long', month: 'long', day: 'numeric' }, lang);

export const STATUS = { pending: 'Request', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' } as const;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
