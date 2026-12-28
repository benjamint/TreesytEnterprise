import type { Metadata } from 'next';
import { StyleDetail } from '@/components/style-detail';
import { seedStyles } from '@/lib/seed';

type Props = { params: Promise<{ slug: string }> };

/** Gives shared links a proper title. Reads the sample catalog until Supabase is connected. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const style = seedStyles.find((s) => s.slug === slug);
  return style ? { title: style.name, description: style.summary, openGraph: { title: style.name, description: style.summary } } : { title: 'Style' };
}

export default async function Page({ params }: Props) { return <StyleDetail slug={(await params).slug} />; }
