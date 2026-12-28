import type { MetadataRoute } from 'next';
import { LANGS, localPath } from '@/lib/i18n';
import { SITE_URL } from '@/lib/meta';
import { getCatalog } from '@/lib/server';

export const revalidate = 60;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { styles } = await getCatalog();
  const paths = ['/', '/styles', ...styles.filter((s) => s.live).map((s) => `/styles/${s.slug}`), '/policies', '/privacy'];
  const at = (lang: 'en' | 'hu', p: string) => SITE_URL + (localPath(lang, p) === '/' ? '' : localPath(lang, p));
  return paths.flatMap((p) => LANGS.map((lang) => ({ url: at(lang, p), alternates: { languages: { en: at('en', p), hu: at('hu', p) } } })));
}
