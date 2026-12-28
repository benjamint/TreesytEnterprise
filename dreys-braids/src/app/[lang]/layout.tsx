import { notFound } from 'next/navigation';
import { LangProvider } from '@/components/lang-provider';
import { SiteFooter, SiteHeader } from '@/components/site-shell';
import { langOf, pageMeta } from '@/lib/meta';
import { LANGS } from '@/lib/i18n';

type Props = { children: React.ReactNode; params: Promise<{ lang: string }> };

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export const generateMetadata = ({ params }: Props) => pageMeta(params, 'home', '/');

export default async function SiteLayout({ children, params }: Props) {
  const lang = langOf((await params).lang);
  if (!lang) notFound();
  return <LangProvider lang={lang}><div lang={lang} className="flex min-h-dvh flex-col"><SiteHeader /><main className="flex-1">{children}</main><SiteFooter /></div></LangProvider>;
}
