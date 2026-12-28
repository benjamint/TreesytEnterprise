import { Home } from '@/components/home';
import { StructuredData } from '@/components/structured-data';
import { SITE_URL, langOf } from '@/lib/meta';
import { businessData } from '@/lib/seo';
import { getCatalog } from '@/lib/server';

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const lang = langOf((await params).lang) ?? 'en';
  const { settings, availability, styles } = await getCatalog();
  return <><StructuredData data={businessData(SITE_URL, settings, availability, styles.filter((s) => s.live), lang)} /><Home /></>;
}
