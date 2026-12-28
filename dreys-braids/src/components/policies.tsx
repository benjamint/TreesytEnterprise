'use client';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useStore } from '@/lib/store';
import { privacyNotice } from '@/lib/privacy';
import { ButtonLink } from './ui';

export function Policies() {
  const { t, lang, href } = useI18n();
  const policies = useStore((s) => s.settings.policies);
  return (
    <div className="wrap max-w-3xl pt-8 md:pt-14">
      <h1 className="page-title">{t.policies.title}</h1>
      <dl className="mt-10 divide-y border-y">{policies.map((p) => <div key={p.title} className="grid gap-2 py-6 sm:grid-cols-[13rem_1fr]"><dt className="font-display text-xl font-semibold">{own(p, 'title', lang)}</dt><dd className="text-lg text-soft">{own(p, 'body', lang)}</dd></div>)}</dl>
      <ButtonLink href={href('/styles')} className="mt-8">{t.policies.cta}</ButtonLink>
    </div>
  );
}

export function Privacy() {
  const { t, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const { intro, updated, sections } = privacyNotice(settings, lang);
  return (
    <div className="wrap max-w-3xl pt-8 md:pt-14">
      <h1 className="page-title">{t.meta.privacy}</h1>
      <p className="mt-4 text-lg">{intro}</p>
      <div className="mt-10 space-y-10">{sections.map(({ title, text = [], list = [] }, i) => {
        const items = list.length > 0 && <ul className="list-disc space-y-2 pl-5">{list.map((x) => <li key={x}>{x}</li>)}</ul>;
        // Contact details and purposes come first; elsewhere the text introduces the list.
        return <section key={title} className="space-y-3 text-ink/85"><h2 className="text-2xl text-ink">{title}</h2>{i < 2 && items}{text.map((x) => <p key={x}>{x}</p>)}{i >= 2 && items}</section>;
      })}</div>
      <p className="mt-10 text-sm text-soft">{updated}</p>
    </div>
  );
}
