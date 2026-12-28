import type { Metadata } from 'next';
import { StyleDetail } from '@/components/style-detail';
import { StructuredData } from '@/components/structured-data';
import { dict } from '@/lib/i18n';
import { SITE_URL, langOf, twins } from '@/lib/meta';
import { styleData, styleText, styleTitle } from '@/lib/seo';
import { getCatalog } from '@/lib/server';

type Props = { params: Promise<{ lang: string; slug: string }> };

/** Gives search results and shared links the style's own title and photo. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: l, slug } = await params;
  const lang = langOf(l) ?? 'en';
  const { settings, styles } = await getCatalog();
  const style = styles.find((s) => s.slug === slug);
  if (!style) return { title: dict[lang].nav.styles, robots: { index: false } };
  const title = styleTitle(style, settings, lang), description = styleText(style, settings, lang);
  return { title, description, openGraph: { title, description, siteName: settings.name, type: 'website', images: [style.photos[0] ?? `/share-${lang}.png`] }, twitter: { card: 'summary_large_image' }, alternates: twins(lang, `/styles/${slug}`) };
}

export default async function Page({ params }: Props) {
  const { lang, slug } = await params;
  const { settings, styles } = await getCatalog();
  const style = styles.find((s) => s.slug === slug);
  return <>{style && <StructuredData data={styleData(SITE_URL, style, settings, langOf(lang) ?? 'en')} />}<StyleDetail slug={slug} /></>;
}
