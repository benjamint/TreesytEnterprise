import type { Metadata } from 'next';
import { LANGS, dict, localPath, type Lang } from './i18n';
import { homeText, homeTitle } from './seo';
import { getCatalog } from './server';

/** The address search engines should list, without a slash at the end. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')).replace(/\/$/, '');

export const langOf = (s: string) => LANGS.find((l) => l === s);

/** Tells search engines and link previews which language a page is in and where its twin lives. */
export const twins = (lang: Lang, path: string): Metadata['alternates'] => ({ canonical: localPath(lang, path), languages: { en: localPath('en', path), hu: localPath('hu', path), 'x-default': localPath('en', path) } });

export async function pageMeta(params: Promise<{ lang: string }>, page: 'home' | 'styles' | 'book' | 'find' | 'booking' | 'policies' | 'privacy', path?: string): Promise<Metadata> {
  const lang = langOf((await params).lang) ?? 'en';
  const m = dict[lang].meta;
  const { settings } = await getCatalog(), { name } = settings;
  const title = page === 'home' ? { absolute: homeTitle(settings, lang), template: `%s | ${name}` } : m[page];
  return {
    title, description: homeText(settings, lang), openGraph: { siteName: name, type: 'website', locale: lang === 'hu' ? 'hu_HU' : 'en_GB', images: [{ url: `/share-${lang}.png`, width: 1200, height: 630, alt: name }] },
    twitter: { card: 'summary_large_image' },
    ...(page === 'home' && settings.seo?.google && { verification: { google: settings.seo.google } }),
    ...(path ? { alternates: twins(lang, path) } : { robots: { index: false } }),
  };
}
