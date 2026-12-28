'use client';
import { Check, Circle, Copy } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { LANGS, localPath, type Lang } from '@/lib/i18n';
import { SAMPLE_PHOTOS } from '@/lib/seed';
import { autoHomeTitle, googleCode, homeText, homeTitle, styleText, styleTitle } from '@/lib/seo';
import { useOrigin } from '@/lib/store';
import { attempt, useStudio } from '@/lib/studio-store';
import type { Settings, Style } from '@/lib/types';
import { SaveBar, done, useDraft } from './studio-kit';
import { PageTitle } from './studio-shell';
import { Button, TextArea, TextField } from './ui';

// About what Google shows before it cuts the text off.
const TITLE = 60, TEXT = 155;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')} …` : s);
const LANG_NAME: Record<Lang, string> = { en: 'English', hu: 'Hungarian' };

function Result({ title, text, path, lang }: { title: string; text: string; path: string; lang: Lang }) {
  const host = useOrigin().replace(/^https?:\/\//, '');
  return (
    <figure className="rounded-2xl border p-4">
      <figcaption className="mb-2 text-sm font-semibold text-soft">On Google, in {LANG_NAME[lang]}</figcaption>
      <div lang={lang}>
        <p className="truncate text-sm">{[host, ...localPath(lang, path).split('/').filter(Boolean)].join(' › ')}</p>
        <p className="mt-1 text-lg leading-snug text-[#1a0dab]">{cut(title, TITLE)}</p>
        <p className="mt-1 text-sm text-ink/80">{cut(text, TEXT)}</p>
      </div>
    </figure>
  );
}

export function StylePreview({ style, lang }: { style: Style; lang: Lang }) {
  const settings = useStudio((s) => s.settings);
  if (!style.name.trim()) return null;
  return <Result lang={lang} path={`/styles/${style.slug || '…'}`} title={`${styleTitle(style, settings, lang)} | ${settings.name}`} text={styleText(style, settings, lang)} />;
}

const count = (n: number, one: string, many: string) => (n === 1 ? `1 style ${one}` : `${n} styles ${many}`);

function checks(s: Settings, live: Style[]) {
  const sample = live.filter((x) => !x.photos[0] || x.photos[0].startsWith(SAMPLE_PHOTOS)).length;
  const noText = live.filter((x) => !x.summary.trim()).length, noHu = live.filter((x) => !x.hu?.summary?.trim()).length;
  return [
    { ok: !!s.area.trim(), title: 'Your city or area', text: 'People search for braids near them. Without this, Google can’t tell where you work.', href: '/studio/settings#studio', go: 'Add your area' },
    { ok: live.length > 0 && !sample, title: 'Your own photos', text: live.length ? `${count(sample, 'still needs a photo', 'still need photos')} of your own work. These also show when a style’s link is shared.` : 'Put a style on your site first.', href: '/studio/styles', go: 'Go to styles' },
    { ok: !noText && !noHu, title: 'A summary for every style', text: [noText && count(noText, 'has no summary', 'have no summary'), noHu && count(noHu, 'has none in Hungarian', 'have none in Hungarian')].filter(Boolean).join(', ') + '.', href: '/studio/styles', go: 'Go to styles' },
    { ok: !!(s.phone.trim() || s.whatsapp.trim()), title: 'A phone or WhatsApp number', text: 'So people who find you can ask a question.', href: '/studio/settings#studio', go: 'Add a number' },
    { ok: !!s.instagram.trim(), title: 'Your Instagram', text: 'Connects your site with your Instagram page.', href: '/studio/settings#studio', go: 'Add Instagram' },
    { ok: !!s.seo?.google, title: 'Your site added to Google', text: 'Helps Google find your pages sooner, and shows you what people searched for.', href: '#connect', go: 'See the steps' },
  ];
}

const LINK = 'font-semibold text-wine underline underline-offset-4';

export function GooglePage() {
  const { settings, styles, saveSettings } = useStudio();
  const origin = useOrigin();
  const { draft: s, dirty, change, merged, reset } = useDraft<Settings>(settings);
  // What was typed or pasted; the saved setting holds only the code itself.
  const [pasted, setPasted] = useState<string | null>(null);
  const seo = s.seo ?? {};
  const set = (p: NonNullable<Settings['seo']>) => change({ seo: { ...seo, ...p } });
  const live = styles.filter((x) => x.live);
  const list = checks(settings, live), left = list.filter((c) => !c.ok);
  const badCode = pasted !== null && googleCode(pasted) === null;
  const length = (typed: string | undefined, max: number, auto: string) => (!typed?.trim() ? `Blank, so your site uses: ${auto}` : typed.trim().length > max ? `${typed.trim().length} characters. Google may cut it off after about ${max}.` : `${typed.trim().length} of about ${max} characters.`);
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); done('Copied', { description: 'Paste it into Google Search Console.' }); } catch { toast.error('Could not copy. Select the text and copy it instead.'); } };
  const H = 'text-2xl';
  return (
    <div className="max-w-3xl">
      <PageTitle title="Google" intro="How your site looks when people search. Most of it happens by itself from your styles, prices and hours." />
      <div className="space-y-12">
        <section aria-labelledby="checks">
          <h2 id="checks" className={H}>{left.length ? 'Help people find you' : 'You’ve done everything here'}</h2>
          <p className="mt-1 text-soft">{list.length - left.length} of {list.length} done{left.length ? '. Start at the top; the first ones help most.' : '. New photos and styles keep your site fresh.'}</p>
          <ul className="mt-4 divide-y border-y">
            {list.map((c) => (
              <li key={c.title} className="flex gap-3 py-4">
                {c.ok ? <Check size={22} className="shrink-0 text-wine" /> : <Circle size={22} className="shrink-0 text-soft" />}
                <div><p className="font-semibold">{c.title}<span className="sr-only">{c.ok ? ', done' : ', to do'}</span></p>{!c.ok && <><p className="text-soft">{c.text}</p><Link href={c.href} className={`${LINK} inline-flex min-h-11 items-center`}>{c.go}</Link></>}</div>
              </li>
            ))}
          </ul>
        </section>
        <section className="space-y-5">
          <div><h2 className={H}>Your home page</h2><p className="mt-1 text-soft">Leave these blank to use the automatic wording. Google sometimes picks other words from your page.</p></div>
          {LANGS.map((lang) => {
            const mine = lang === 'hu' ? seo.hu ?? {} : seo, put = (p: { title?: string; text?: string }) => set(lang === 'hu' ? { hu: { ...seo.hu, ...p } } : p);
            const blank: Settings = { ...s, seo: undefined };
            return (
              <div key={lang} className="space-y-5 border-b pb-8">
                <Result lang={lang} path="/" title={homeTitle(s, lang)} text={homeText(s, lang)} />
                <TextField label={`Title in ${LANG_NAME[lang]}`} lang={lang} maxLength={90} hint={length(mine.title, TITLE, autoHomeTitle(blank, lang))} value={mine.title ?? ''} onChange={(e) => put({ title: e.target.value })} />
                <TextArea label={`Description in ${LANG_NAME[lang]}`} lang={lang} rows={2} maxLength={300} hint={length(mine.text, TEXT, homeText(blank, lang))} value={mine.text ?? ''} onChange={(e) => put({ text: e.target.value })} />
              </div>
            );
          })}
          <figure className="max-w-sm overflow-hidden rounded-2xl border"><Image src="/share-hu.png" alt="" width={1200} height={630} className="w-full" /><figcaption className="p-4 text-soft">This picture shows when you share your home page on WhatsApp or Facebook. A style’s link shows that style’s first photo.</figcaption></figure>
        </section>
        <section>
          <h2 className={H}>Your styles</h2>
          <p className="mt-1 text-soft">Each style has its own page that people can find. Its name, summary and starting price are what Google reads. To change them, edit the style.</p>
          {live.length ? <ul className="mt-4 divide-y border-y">{live.map((x) => <li key={x.id}><Link href={`/studio/styles/${x.id}`} className="group block py-3"><span className="block font-semibold group-hover:text-wine">{styleTitle(x, settings, 'en')}</span><span className="block text-sm text-soft">{styleText(x, settings, 'en')}</span></Link></li>)}</ul> : <p className="mt-4 rounded-2xl bg-mist p-5 text-soft">No style is showing on your site yet.</p>}
        </section>
        <section id="connect" className="scroll-mt-6">
          <h2 className={H}>Add your site to Google</h2>
          <p className="mt-1 text-soft">Free, and you do it once. You need a Google account.</p>
          <ol className="mt-4 list-decimal space-y-5 pl-5">
            <li>Open <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className={LINK}>Google Search Console</a>, choose <strong>URL prefix</strong> and enter your address.<Copyable text={origin} onCopy={copy} /></li>
            <li>Under other ways to verify, choose <strong>HTML tag</strong>. Copy the whole tag, paste it here and press Save.
              <div className="mt-3"><TextField label="HTML tag from Google" placeholder='<meta name="google-site-verification" …' autoComplete="off" value={pasted ?? seo.google ?? ''} error={badCode ? 'This doesn’t look like Google’s tag. Copy the line that starts with <meta.' : undefined} onChange={(e) => { setPasted(e.target.value); set({ google: googleCode(e.target.value) ?? seo.google ?? '' }); }} /></div></li>
            <li>Wait two minutes, then go back to Google and press <strong>Verify</strong>.</li>
            <li>In Search Console, open <strong>Sitemaps</strong> and add this. It lists all your pages, and updates by itself.<Copyable text={`${origin}/sitemap.xml`} onCopy={copy} /></li>
          </ol>
          <p className="mt-6 rounded-2xl bg-mist p-4">New pages can take from a few days to a few weeks to show up. To appear on Google Maps too, make a free <a href="https://www.google.com/business/" target="_blank" rel="noreferrer" className={LINK}>Google Business Profile</a>. It can show your address to everyone, so check that setting if you work from home.</p>
        </section>
      </div>
      <SaveBar label="Save" dirty={dirty || badCode} problem={badCode ? 'Check the tag from Google.' : ''} onDiscard={() => { reset(); setPasted(null); }} onSave={async () => {
        const next = merged(), t = (x?: string) => x?.trim() ?? '', v = next.seo ?? {};
        if (!await attempt(() => saveSettings({ ...next, seo: { title: t(v.title), text: t(v.text), google: t(v.google), hu: { title: t(v.hu?.title), text: t(v.hu?.text) } } }))) return;
        const added = !!v.google && v.google !== settings.seo?.google;
        reset(); setPasted(null);
        done('Saved', { description: added ? 'Wait two minutes, then press Verify in Google Search Console.' : 'It’s on your site within a minute or two. Google shows it after its next visit, which can take days.' });
      }} />
    </div>
  );
}

function Copyable({ text, onCopy }: { text: string; onCopy: (text: string) => void }) {
  return <span className="mt-2 flex flex-wrap items-center gap-2"><code className="min-w-0 break-all rounded-xl bg-mist px-3 py-2 text-sm">{text}</code><Button size="sm" variant="secondary" aria-label={`Copy ${text}`} onClick={() => onCopy(text)}><Copy size={15} />Copy</Button></span>;
}
