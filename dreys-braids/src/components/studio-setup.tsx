'use client';
import { ChevronRight, Copy, Download, Plus, Search, Share2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { addDays, holdsSlot } from '@/lib/engine';
import { WEEKDAYS, day, longDay, money, time } from '@/lib/format';
import { useNow, useOrigin } from '@/lib/store';
import { attempt, auth, useStudio } from '@/lib/studio-store';
import { localPath, own, type Lang } from '@/lib/i18n';
import type { Availability, Settings, Window } from '@/lib/types';
import { SaveBar, done, useDraft } from './studio-kit';
import { NewPassword } from './studio-login';
import { PageTitle } from './studio-shell';
import { shareLink } from './style-detail';
import { Button, IconButton, NumberField, Select, TextArea, TextField, Toggle } from './ui';

const TIMES = Array.from({ length: 48 }, (_, i) => i * 30);
const DAY_WINDOW: Window = { start: 540, end: 1080 };
const badWindows = (ws: Window[]) => ws.some((w) => w.end <= w.start) || [...ws].sort((a, b) => a.start - b.start).some((w, i, all) => i > 0 && w.start < all[i - 1].end);

function Windows({ list, onChange, label }: { list: Window[]; onChange: (w: Window[]) => void; label: string }) {
  const edit = (i: number, p: Partial<Window>) => onChange(list.map((w, k) => (k === i ? { ...w, ...p } : w)));
  const last = list.at(-1);
  const sel = 'h-11 rounded-xl border border-ink/20 bg-paper px-2';
  return (
    <div className="space-y-2">
      {list.map((w, i) => (
        <div key={i} className="flex items-center gap-2">
          <select aria-label={`${label} opens`} className={sel} value={w.start} onChange={(e) => edit(i, { start: Number(e.target.value) })}>{TIMES.map((t) => <option key={t} value={t}>{time(t)}</option>)}</select>
          <span>to</span>
          <select aria-label={`${label} closes`} className={sel} value={w.end} onChange={(e) => edit(i, { end: Number(e.target.value) })}>{[...TIMES.slice(1), 1440].map((t) => <option key={t} value={t}>{t === 1440 ? 'Midnight' : time(t)}</option>)}</select>
          {list.length > 1 && <IconButton label={`Remove ${label} ${time(w.start)} to ${time(w.end)}`} onClick={() => onChange(list.filter((_, k) => k !== i))}><Trash2 size={17} /></IconButton>}
        </div>
      ))}
      {!badWindows(list) && list.slice(1).map((w, i) => <p key={i} className="text-sm text-soft">Break from {time(list[i].end)} to {time(w.start)}</p>)}
      {last && last.end - last.start >= 180 && <button type="button" className="min-h-11 text-sm font-semibold text-wine" onClick={() => { const noon = Math.round((last.start + last.end) / 120) * 60 - 60; onChange([...list.slice(0, -1), { start: last.start, end: noon }, { start: noon + 60, end: last.end }]); }}>Add a break</button>}
      {badWindows(list) && <p className="text-sm font-medium text-alert">These hours overlap or end before they start.</p>}
    </div>
  );
}

export function AvailabilityPage() {
  const { availability, saveAvailability, bookings } = useStudio();
  const now = useNow();
  const { draft: a, dirty, change: set, merged, reset } = useDraft<Availability>(availability);
  const [date, setDate] = useState('');
  const setDay = (d: number, w: Window[]) => set({ weekly: a.weekly.map((x, i) => (i === d ? w : x)) });
  const setOverride = (d: string, p: Partial<Availability['overrides'][number]>) => set({ overrides: a.overrides.map((o) => (o.date === d ? { ...o, ...p } : o)) });
  const bad = a.weekly.some(badWindows) || a.overrides.some((o) => badWindows(o.windows));
  /** Bookings on a date that its hours no longer cover. They stay; the owner should know. */
  const outside = (d: string, windows: Window[]) => bookings.filter((b) => b.date === d && holdsSlot(b) && !windows.some((w) => b.start >= w.start && b.start + b.minutes <= w.end)).length;
  const upcoming = a.overrides.filter((o) => o.date >= now.date).sort((x, y) => x.date.localeCompare(y.date));
  return (
    <div className="max-w-4xl">
      <PageTitle title="Hours" intro="When clients can book you. Changes here never cancel bookings you already have." />
      <section>
        <h2 className="text-2xl">Weekly hours</h2>
        <p className="mb-2 mt-1 text-soft">Your normal week. An appointment has to finish before you close.</p>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <div key={d} className="grid items-start gap-x-8 gap-y-2 border-b py-3 sm:grid-cols-[13rem_1fr]">
            <Toggle label={WEEKDAYS[d]} checked={a.weekly[d].length > 0} onChange={(on) => setDay(d, on ? [DAY_WINDOW] : [])} />
            {a.weekly[d].length ? <Windows label={WEEKDAYS[d]} list={a.weekly[d]} onChange={(w) => setDay(d, w)} /> : <p className="flex min-h-11 items-center text-soft">Closed</p>}
          </div>
        ))}
        {a.weekly.every((w) => !w.length) && <p className="mt-4 rounded-2xl bg-honey-pale p-4">Every day is closed, so nobody can book. Switch on the days you work.</p>}
      </section>
      <section className="mt-12">
        <h2 className="text-2xl">Days off and special hours</h2>
        <p className="mt-1 text-soft">For one date that is different from your normal week. Going away for several days? <Link href="/studio/bookings" className="font-semibold text-wine underline">Block them on the calendar</Link></p>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!date || a.overrides.some((o) => o.date === date)) { toast.error(date ? 'That date is already in the list.' : 'Choose a date first.'); return; } set({ overrides: [...a.overrides, { date, windows: [], note: '' }] }); setDate(''); }}>
          <div className="w-52"><TextField label="Date" type="date" min={now.date} value={date} onChange={(e) => setDate(e.target.value)} /></div><Button type="submit" variant="secondary"><Plus size={18} />Add date</Button>
        </form>
        <div className="mt-4">{!upcoming.length && <p className="rounded-2xl bg-mist p-5 text-soft">No special dates coming up. Your weekly hours apply every week.</p>}{upcoming.map((o) => (
          <div key={o.date} className="grid items-start gap-3 border-b py-4 sm:grid-cols-[13rem_1fr_auto]">
            <div><p className="font-semibold">{longDay(o.date)}</p><Toggle label={o.windows.length ? 'Open' : 'Closed all day'} checked={o.windows.length > 0} onChange={(on) => setOverride(o.date, { windows: on ? [DAY_WINDOW] : [] })} /></div>
            <div className="space-y-3">{o.windows.length > 0 && <Windows label={longDay(o.date)} list={o.windows} onChange={(windows) => setOverride(o.date, { windows })} />}{outside(o.date, o.windows) > 0 && <p className="rounded-2xl bg-honey-pale p-4">You have {outside(o.date, o.windows) === 1 ? 'a booking' : `${outside(o.date, o.windows)} bookings`} outside these hours. Closing doesn&apos;t cancel; move or cancel from Bookings.</p>}<TextField label="Private note" hint="Clients never see this." value={o.note} onChange={(e) => setOverride(o.date, { note: e.target.value })} /></div>
            <IconButton label={`Use normal hours on ${longDay(o.date)}`} onClick={() => set({ overrides: a.overrides.filter((x) => x.date !== o.date) })}><Trash2 size={18} /></IconButton>
          </div>
        ))}</div>
      </section>
      <section className="mt-12">
        <h2 className="mb-4 text-2xl">Booking rules</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField label="Notice you need (hours)" hint={a.minNoticeHours ? `Clients have to book at least ${a.minNoticeHours} ${a.minNoticeHours === 1 ? 'hour' : 'hours'} ahead.` : 'Clients can book right up to the start.'} value={a.minNoticeHours} onValue={(minNoticeHours) => set({ minNoticeHours })} />
          <NumberField label="How far ahead (days)" hint={now.date && `Today, clients can book up to ${day(addDays(now.date, a.maxDaysAhead), { day: 'numeric', month: 'long', year: 'numeric' })}.`} min={1} max={365} value={a.maxDaysAhead} onValue={(n) => set({ maxDaysAhead: Math.min(365, Math.round(n)) })} />
          <NumberField label="Break between clients (minutes)" hint="Time to clean up and rest after each appointment." step={5} value={a.buffer} onValue={(buffer) => set({ buffer })} />
          <NumberField label="Most clients per day" hint="Once you reach this, the day shows as full." min={1} value={a.maxPerDay} onValue={(maxPerDay) => set({ maxPerDay })} />
          <Select label="Offer start times every" hint={`For example 9:00, ${time(540 + a.step)}, ${time(540 + a.step * 2)}.`} value={a.step} onChange={(e) => set({ step: Number(e.target.value) })}>{[15, 30, 60, 120].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : m === 60 ? 'hour' : '2 hours'}</option>)}</Select>
        </div>
      </section>
      <SaveBar label="Save hours" dirty={dirty} problem={bad ? 'Some hours overlap or end before they start.' : ''} onDiscard={reset} onSave={async () => {
        const next = merged(), sorted = { ...next, weekly: next.weekly.map((w) => [...w].sort((x, y) => x.start - y.start)) };
        if (!await attempt(() => saveAvailability(sorted))) return;
        reset(); done('Hours saved', { description: 'Clients see the new times on your site now.' });
      }} />
    </div>
  );
}

export function SharePage() {
  const { settings, styles, categories } = useStudio();
  const origin = useOrigin();
  const [path, setPath] = useState('/');
  const [lang, setLang] = useState<Lang>('hu');
  const [qr, setQr] = useState('');
  const full = localPath(lang, path);
  const url = origin + (full === '/' ? '' : full);
  const live = styles.filter((s) => s.live);
  useEffect(() => { let on = true; void QRCode.toString(url || '-', { type: 'svg', margin: 1, color: { dark: '#21121a', light: '#ffffff' } }).then((s) => { if (on) setQr(s); }); return () => { on = false; }; }, [url]);
  const style = live.find((s) => path === `/styles/${s.slug}`);
  const caption = lang === 'hu'
    ? `${style ? `Már foglalható: ${own(style, 'name', 'hu')}.` : 'Lehet hozzám időpontot foglalni!'} Nézd meg az árakat, válassz frizurát és időpontot itt: ${url}`
    : `${style ? `${style.name} is open for booking.` : 'My books are open.'} See prices, pick your style and choose a time here: ${url}`;
  const copy = async (text: string, msg: string, next: string) => { try { await navigator.clipboard.writeText(text); done(msg, { description: next }); } catch { toast.error('Could not copy. Select the text and copy it instead.'); } };
  return (
    <div className="max-w-4xl">
      <PageTitle title="Share" intro="Send clients straight to your booking site. Copy the link, or use the ready-made message or QR code." />
      <Link href="/studio/google" className="group mb-8 flex items-center gap-4 rounded-2xl bg-blush p-4"><Search size={22} className="shrink-0 text-wine" /><span><span className="block font-semibold group-hover:text-wine">Get found on Google</span><span className="block text-sm text-ink/80">See how your site looks in search and what still helps</span></span></Link>
      <div className="grid gap-10 md:grid-cols-[1fr_16rem]">
        <div className="space-y-6">
          <Select label="Where should the link go?" value={path} onChange={(e) => setPath(e.target.value)}>
            <option value="/">Home page</option><option value="/styles">All styles</option>
            <optgroup label="Category">{categories.filter((c) => live.some((s) => s.categoryId === c.id)).map((c) => <option key={c.id} value={`/styles?category=${c.slug}`}>{c.name}</option>)}</optgroup>
            <optgroup label="One style">{live.map((s) => <option key={s.id} value={`/styles/${s.slug}`}>{s.name}</option>)}</optgroup>
          </Select>
          <Select label="Language" hint="Visitors can switch language on the site. Browsers set to Hungarian open the Hungarian version of either link." value={lang} onChange={(e) => setLang(e.target.value as Lang)}><option value="hu">Hungarian</option><option value="en">English</option></Select>
          <TextField label="Your link" readOnly value={url} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2"><Button onClick={() => copy(url, 'Link copied', 'Paste it in your Instagram bio, a story or a message.')}><Copy size={17} />Copy link</Button><Button variant="secondary" onClick={() => shareLink(settings.name, url)}><Share2 size={17} />Share</Button><a href={url || '/'} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center px-3 font-semibold text-wine underline underline-offset-4">See what clients see</a></div>
          <div><p className="mb-1.5 text-sm font-semibold">Ready-made message</p><p lang={lang} className="break-words rounded-2xl bg-mist p-4">{caption}</p><Button variant="ghost" size="sm" className="mt-2 -ml-3" onClick={() => copy(caption, 'Message copied', 'Paste it under a post or in a chat.')}><Copy size={16} />Copy message</Button></div>
        </div>
        <div><div className="rounded-3xl border p-4" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: qr }} /><Button variant="secondary" className="mt-3 w-full" disabled={!qr} onClick={async () => { const href = await QRCode.toDataURL(url, { width: 1200, margin: 2, color: { dark: '#21121a', light: '#ffffff' } }); Object.assign(document.createElement('a'), { href, download: 'booking-qr.png' }).click(); done('QR code saved', { description: 'Look in your downloads. Print it, or add it to a post.' }); }}><Download size={17} />Download QR code</Button><p className="mt-2 text-sm text-soft">Clients point their phone camera at it to open your link. Good for a mirror, business card or front door.</p></div>
      </div>
    </div>
  );
}

const CURRENCIES = ['HUF', 'EUR', 'USD', 'CAD', 'GBP', 'GHS', 'NGN', 'KES', 'ZAR', 'XOF', 'AED', 'AUD', 'JMD'];

export function SettingsPage() {
  const { settings, saveSettings } = useStudio();
  const { draft: s, dirty, change: set, merged, reset } = useDraft<Settings>(settings);
  const [login, setLogin] = useState('');
  useEffect(() => { void auth.getSession().then(({ data }) => setLogin(data.session?.user.email ?? '')); }, []);
  const setHu = (p: NonNullable<Settings['hu']>) => set({ hu: { ...s.hu, ...p } });
  const setPolicyHu = (i: number, p: { title?: string; body?: string }) => set({ policies: s.policies.map((x, k) => (k === i ? { ...x, hu: { ...x.hu, ...p } } : x)) });
  const text = (k: 'name' | 'tagline' | 'phone' | 'email' | 'instagram' | 'whatsapp' | 'area' | 'address') => ({ value: s[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });
  const zones = Intl.supportedValuesOf('timeZone');
  const halfPolicy = s.policies.some((p) => !p.title.trim() !== !p.body.trim());
  const problem = !s.name.trim() ? 'Give your studio a name.' : halfPolicy ? 'One policy is missing its title or wording.' : '';
  const H = 'mb-4 text-2xl', AT = 'scroll-mt-6 space-y-5';
  return (
    <div className="max-w-3xl space-y-12">
      <div className="mb-6"><PageTitle title="Settings" intro="Your details, deposits and policies. Clients see these on your site and in their emails." />
        <nav aria-label="On this page" className="flex flex-wrap gap-2">{[['studio', 'Your studio'], ['hungarian', 'In Hungarian'], ['deposits', 'Bookings and deposits'], ['policies', 'Policies'], ['login', 'Your login']].map(([id, l]) => <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center rounded-full bg-mist px-4 text-sm font-semibold hover:bg-blush">{l}</a>)}<Link href="/studio/settings/privacy" className="inline-flex min-h-11 items-center gap-1 rounded-full bg-blush px-4 text-sm font-semibold hover:bg-mist">Privacy<ChevronRight size={16} /></Link></nav></div>
      <section id="studio" className={AT}><h2 className={H}>Your studio</h2>
        <TextField label="Business name" {...text('name')} /><TextField label="Headline" hint="The big line on your home page." maxLength={70} {...text('tagline')} /><TextArea label="About" hint="A few sentences about you and your studio." rows={3} value={s.about} onChange={(e) => set({ about: e.target.value })} />
        <div className="grid gap-5 sm:grid-cols-2"><TextField label="Phone" type="tel" hint="Shown at the bottom of your site." {...text('phone')} /><TextField label="Email" type="email" hint="Shown on your site. Replies to booking emails come here." {...text('email')} /><TextField label="Instagram" placeholder="@yourname" {...text('instagram')} /><TextField label="WhatsApp" type="tel" placeholder="+36 …" hint="With country code. Adds “send a photo” links to your site." {...text('whatsapp')} /><TextField label="Area" hint="Public, such as your city or district. Helps people nearby find you on Google." {...text('area')} /></div>
        <TextField label="Full address" hint="Private. Clients get it only once their booking is confirmed." autoComplete="street-address" {...text('address')} />
        <div className="grid gap-5 sm:grid-cols-2"><Select label="Currency" hint="Changes the symbol only. Your prices keep their numbers." value={s.currency} onChange={(e) => set({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c} value={c}>{c} ({money(1000, c)})</option>)}</Select><Select label="Time zone" value={s.timeZone} onChange={(e) => set({ timeZone: e.target.value })}>{[...new Set([s.timeZone, ...zones])].map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}</Select></div>
      </section>
      <section id="hungarian" className={AT}><h2 className={H}>In Hungarian</h2><p className="-mt-3 text-soft">For the Hungarian version of your site. Anything left blank shows in English there.</p>
        <TextField label="Headline in Hungarian" lang="hu" maxLength={70} value={s.hu?.tagline ?? ''} onChange={(e) => setHu({ tagline: e.target.value })} /><TextArea label="About in Hungarian" lang="hu" rows={3} value={s.hu?.about ?? ''} onChange={(e) => setHu({ about: e.target.value })} />
        {s.depositType !== 'none' && <TextArea label="How clients pay the deposit, in Hungarian" lang="hu" rows={2} value={s.hu?.depositNote ?? ''} onChange={(e) => setHu({ depositNote: e.target.value })} />}
      </section>
      <section id="deposits" className={AT}><h2 className={H}>Bookings and deposits</h2>
        <Toggle label="Confirm bookings automatically" hint={s.autoConfirm ? 'Clients get the appointment straight away, without waiting for you.' : 'You answer each request yourself. The time is held until you do.'} checked={s.autoConfirm} onChange={(autoConfirm) => set({ autoConfirm })} />
        <div className="grid gap-5 sm:grid-cols-2"><Select label="Deposit" hint={s.depositType === 'none' ? 'Clients pay everything at the appointment.' : 'The site tells clients the amount. It doesn’t take the payment.'} value={s.depositType} onChange={(e) => set({ depositType: e.target.value as Settings['depositType'] })}><option value="none">No deposit</option><option value="percent">Percentage of the price</option><option value="fixed">Fixed amount</option></Select>{s.depositType !== 'none' && <NumberField label={s.depositType === 'percent' ? 'Percent' : `Amount (${s.currency})`} max={s.depositType === 'percent' ? 100 : undefined} value={s.depositValue} onValue={(n) => set({ depositValue: s.depositType === 'percent' ? Math.min(100, n) : n })} />}</div>
        {s.depositType !== 'none' && <TextArea label="How clients pay the deposit" hint="Shown when they book and in their email." rows={2} value={s.depositNote} onChange={(e) => set({ depositNote: e.target.value })} />}
        <NumberField label="Clients can move or cancel online until (hours before)" hint="After that they have to contact you. If you change this, update your policy wording below too." value={s.cancelNoticeHours} onValue={(cancelNoticeHours) => set({ cancelNoticeHours })} />
      </section>
      <section id="policies" className="scroll-mt-6"><h2 className={H}>Policies</h2><p className="-mt-3 mb-5 text-soft">Your house rules. Clients agree to them when they book.</p><div className="space-y-6">
        {s.policies.map((p, i) => <div key={i} className="space-y-3 border-b pb-6"><div className="flex items-end gap-2"><div className="flex-1"><TextField label="Title" value={p.title} onChange={(e) => set({ policies: s.policies.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })} /></div><IconButton label={`Remove ${p.title || 'policy'}`} onClick={() => set({ policies: s.policies.filter((_, k) => k !== i) })}><Trash2 size={18} /></IconButton></div><TextArea label="Wording" rows={2} value={p.body} onChange={(e) => set({ policies: s.policies.map((x, k) => (k === i ? { ...x, body: e.target.value } : x)) })} /><TextField label="Title in Hungarian" lang="hu" value={p.hu?.title ?? ''} onChange={(e) => setPolicyHu(i, { title: e.target.value })} /><TextArea label="Wording in Hungarian" lang="hu" rows={2} value={p.hu?.body ?? ''} onChange={(e) => setPolicyHu(i, { body: e.target.value })} /></div>)}
        <Button variant="secondary" onClick={() => set({ policies: [...s.policies, { title: '', body: '' }] })}><Plus size={18} />Add policy</Button></div>
      </section>
      <SaveBar label="Save settings" dirty={dirty} problem={problem} onDiscard={reset} onSave={async () => {
        const next = merged(), clean = { ...next, name: next.name.trim(), policies: next.policies.filter((p) => p.title.trim()) };
        if (!await attempt(() => saveSettings(clean))) return;
        reset(); done('Settings saved', { description: 'Your site shows the changes now.', action: { label: 'See site', onClick: () => window.open('/', '_blank') } });
      }} />
      <section id="login" className="max-w-sm scroll-mt-6 border-t pt-10"><h2 className={H}>Your login</h2>{login && <p className="-mt-3 mb-5 text-soft">Signed in as {login}. Emails about new bookings go to this address.</p>}<NewPassword /><Button variant="ghost" className="mt-6 -ml-5" onClick={() => auth.signOut()}>Sign out</Button></section>
    </div>
  );
}
