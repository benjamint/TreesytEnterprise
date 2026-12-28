import type { Metadata } from 'next';
import { StyleDetail } from '@/components/style-detail';
import { dict, own } from '@/lib/i18n';
import { langOf, twins } from '@/lib/meta';
import { getCatalog } from '@/lib/server';

type Props = { params: Promise<{ lang: string; slug: string }> };

/** Gives shared links a proper title. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: l, slug } = await params;
  const lang = langOf(l) ?? 'en';
  const style = (await getCatalog()).styles.find((s) => s.slug === slug);
  if (!style) return { title: dict[lang].nav.styles };
  const title = own(style, 'name', lang), description = own(style, 'summary', lang);
  return { title, description, openGraph: { title, description, images: [`/share-${lang}.png`] }, twitter: { card: 'summary_large_image' }, alternates: twins(lang, `/styles/${slug}`) };
}

export default async function Page({ params }: Props) { return <StyleDetail slug={(await params).slug} />; }
