import { fromPrice } from './engine';
import { money } from './format';
import { dict, localPath, own, type Lang } from './i18n';
import type { Availability, Settings, Style } from './types';

// What search engines see. The studio previews use these same functions, so a preview can't differ from the real page.

/** The owner's own wording for one language. Blank means automatic; English is never used on the Hungarian site. */
const custom = (s: Settings, key: 'title' | 'text', lang: Lang) => (lang === 'hu' ? s.seo?.hu : s.seo)?.[key]?.trim();
const place = (name: string, area: string) => [name, area.trim()].filter(Boolean).join(', ');

export const autoHomeTitle = (s: Settings, lang: Lang) => `${place(s.name, s.area)}: ${dict[lang].meta.home}`;
export const homeTitle = (s: Settings, lang: Lang) => custom(s, 'title', lang) || autoHomeTitle(s, lang);
export const homeText = (s: Settings, lang: Lang) => custom(s, 'text', lang) || dict[lang].meta.homeText;

/** Without the business name, which the page template adds. */
export const styleTitle = (style: Style, s: Settings, lang: Lang) => place(own(style, 'name', lang), s.area);
export const styleText = (style: Style, s: Settings, lang: Lang) => [own(style, 'summary', lang).trim(), `${dict[lang].common.from(money(fromPrice(style), s.currency))}.`, dict[lang].meta.bookOnline].filter(Boolean).join(' ');

/** Google Search Console hands out a whole tag; people paste either that or only the code. Null when it is neither. */
export function googleCode(pasted: string): string | null {
  const code = (/content\s*=\s*["']([^"']*)["']/i.exec(pasted)?.[1] ?? pasted).trim();
  return code === '' || /^[\w-]{20,100}$/.test(code) ? code : null;
}

const clock = (m: number) => (m >= 1440 ? '23:59' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The business as Google reads it. Only what the site already shows: never the private address. */
export function businessData(site: string, s: Settings, a: Availability, live: Style[], lang: Lang) {
  const prices = live.map(fromPrice), handle = s.instagram.trim().replace(/^@/, '');
  return {
    '@context': 'https://schema.org', '@type': 'HairSalon', '@id': `${site}/#business`,
    name: s.name, description: own(s, 'about', lang) || homeText(s, lang), url: site + localPath(lang, '/'), image: `${site}/share-${lang}.png`,
    ...(s.phone.trim() && { telephone: s.phone.trim() }), ...(s.email.trim() && { email: s.email.trim() }),
    ...(handle && { sameAs: [`https://www.instagram.com/${encodeURIComponent(handle)}`] }),
    ...(s.area.trim() && { address: { '@type': 'PostalAddress', addressLocality: s.area.trim(), ...(s.timeZone === 'Europe/Budapest' && { addressCountry: 'HU' }) } }),
    ...(prices.length && { priceRange: `${money(Math.min(...prices), s.currency)} – ${money(Math.max(...prices), s.currency)}` }),
    openingHoursSpecification: a.weekly.flatMap((ws, d) => ws.map((w) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS[d], opens: clock(w.start), closes: clock(w.end) }))),
  };
}

export function styleData(site: string, style: Style, s: Settings, lang: Lang) {
  const url = site + localPath(lang, `/styles/${style.slug}`), name = own(style, 'name', lang), photo = style.photos[0];
  const crumbs: [string, string][] = [[s.name, site + localPath(lang, '/')], [dict[lang].nav.styles, site + localPath(lang, '/styles')], [name, url]];
  return [
    {
      '@context': 'https://schema.org', '@type': 'Service', name, description: own(style, 'description', lang) || own(style, 'summary', lang), url,
      ...(photo && { image: new URL(photo, site).href }), provider: { '@type': 'HairSalon', '@id': `${site}/#business`, name: s.name, url: site },
      offers: { '@type': 'Offer', url, priceCurrency: s.currency, priceSpecification: { '@type': 'PriceSpecification', minPrice: fromPrice(style), priceCurrency: s.currency } },
    },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([label, item], i) => ({ '@type': 'ListItem', position: i + 1, name: label, item })) },
  ];
}
