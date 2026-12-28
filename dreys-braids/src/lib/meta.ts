import type { Metadata } from 'next';
import { LANGS, dict, localPath, type Lang } from './i18n';
import { seedSettings } from './seed';

export const langOf = (s: string) => LANGS.find((l) => l === s);

/** Tells search engines and link previews which language a page is in and where its twin lives. */
export const twins = (lang: Lang, path: string): Metadata['alternates'] => ({ canonical: localPath(lang, path), languages: { en: localPath('en', path), hu: localPath('hu', path) } });

export async function pageMeta(params: Promise<{ lang: string }>, page: 'home' | 'styles' | 'book' | 'find' | 'booking' | 'policies', path?: string): Promise<Metadata> {
  const lang = langOf((await params).lang) ?? 'en';
  const m = dict[lang].meta;
  const title = page === 'home' ? { default: `${seedSettings.name}: ${m.home}`, template: `%s | ${seedSettings.name}` } : m[page];
  return {
    title, description: m.homeText, openGraph: { siteName: seedSettings.name, type: 'website', locale: lang === 'hu' ? 'hu_HU' : 'en_GB' },
    ...(path ? { alternates: twins(lang, path) } : { robots: { index: false } }),
  };
}
