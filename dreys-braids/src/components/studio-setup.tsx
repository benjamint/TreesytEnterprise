'use client';
import { Copy, Download, Plus, Share2, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { download } from '@/lib/browser';
import { holdsSlot } from '@/lib/engine';
import { WEEKDAYS, longDay, money, time } from '@/lib/format';
import { useNow, useOrigin } from '@/lib/store';
import { attempt, auth, useStudio } from '@/lib/studio-store';
import { localPath, own, type Lang } from '@/lib/i18n';
import type { Availability, Settings, Window } from '@/lib/types';
import { NewPassword } from './studio-login';
import { PageTitle } from './studio-shell';
import { shareLink } from './style-detail';
import { Button, IconButton, NumberField, Select, TextArea, TextField, Toggle } from './ui';

const TIMES = Array.from({ length: 48 }, (_, i) => i * 30);
const DAY_WINDOW: Window = { start: 540, end: 1080 };
const badWindows = (ws: Window[]) => ws.some((w) => w.end <= w.start) || [...ws].sort((a, b) => a.start - b.start).some((w, i, all) => i > 0 && w.start < all[i - 1].end);

function Windows({ list, onChange, label }: { list: Window[]; onChange: (w: Window[]) => void; label: string }) {
  const edit = (i: number, p: Partial<Window>) => onChange(list.map((w, k) => (k === i ? { ...w, ...p } : w)));
  const sel = 'h-11 rounded-xl border border-ink/20 bg-paper px-2';
  return (
    <div className="space-y-2">
      {list.map((w, i) => (
        <div key={i} className="flex items-center gap-2">
          <select aria-label={`${label} opens`} className={sel} value={w.start} onChange={(e) => edit(i, { start: Number(e.target.value) })}>{TIMES.map((t) => <option key={t} value={t}>{time(t)}</option>)}</select>
          <span>to</span>
          <select aria-label={`${label} closes`} className={sel} value={w.end} onChange={(e) => edit(i, { end: Number(e.target.value) })}>{[...TIMES.slice(1), 1440].map((t) => <option key={t} value={t}>{t === 1440 ? 'Midnight' : time(t)}</option>)}</select>
          {list.length > 1 && <IconButton label={`Remove these ${label} hours`} onClick={() => onChange(list.filter((_, k) => k !== i))}><Trash2 size={17} /></IconButton>}
        </div>
      ))}
      {list.length > 0 && list.at(-1)!.end <= 1320 && <button type="button" className="min-h-9 text-sm font-semibold text-wine" onClick={() => { const end = list.at(-1)!.end; onChange([...list, { start: end + 60, end: Math.min(1440, end + 180) }]); }}>Add a break</button>}
      {badWindows(list) && <p className="text-sm font-medium text-alert">These hours overlap or end before they start.</p>}
    </div>
  );
}

export function AvailabilityPage() {
  const { availability, saveAvailability, bookings } = useStudio();
  const now = useNow();
  const [a, setA] = useState<Availability>(availability);
  const [date, setDate] = useState('');
  const set = (p: Partial<Availability>) => setA({ ...a, ...p });
  const setDay = (d: number, w: Window[]) => set({ weekly: a.weekly.map((x, i) => (i === d ? w : x)) });
  const setOverride = (d: string, p: Partial<Availability['overrides'][number]>) => set({ overrides: a.overrides.map((o) => (o.date === d ? { ...o, ...p } : o)) });
  const bad = a.weekly.some(badWindows) || a.overrides.some((o) => badWindows(o.windows));
  const clash = date ? bookings.filter((b) => b.date === date && holdsSlot(b)).length : 0;
  const upcoming = a.overrides.filter((o) => o.date >= now.date).sort((x, y) => x.date.localeCompare(y.date));
  return (
    <div className="max-w-4xl">
      <PageTitle title="Hours" />
      <section>
        <h2 className="mb-2 text-2xl">Weekly hours</h2>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <div key={d} className="grid items-start gap-x-8 gap-y-2 border-b py-3 sm:grid-cols-[13rem_1fr]">
            <Toggle label={WEEKDAYS[d]} checked={a.weekly[d].length > 0} onChange={(on) => setDay(d, on ? [DAY_WINDOW] : [])} />
            {a.weekly[d].length ? <Windows label={WEEKDAYS[d]} list={a.weekly[d]} onChange={(w) => setDay(d, w)} /> : <p className="flex min-h-11 items-center text-soft">Closed</p>}
          </div>
        ))}
      </section>
      <section className="mt-12">
        <h2 className="text-2xl">Days off and special hours</h2>
        <p className="mt-1 text-soft">These replace your weekly hours on that date.</p>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!date || a.overrides.some((o) => o.date === date)) { toast.error(date ? 'That date is already in the list.' : 'Choose a date first.'); return; } set({ overrides: [...a.overrides, { date, windows: [], note: '' }] }); setDate(''); }}>
          <div className="w-52"><TextField label="Date" type="date" min={now.date} value={date} onChange={(e) => setDate(e.target.value)} /></div><Button type="submit" variant="secondary"><Plus size={18} />Add date</Button>
        </form>
        {clash > 0 && <p className="mt-3 rounded-2xl bg-honey-pale p-4">You already have {clash} {clash === 1 ? 'booking' : 'bookings'} that day. Closing it won&apos;t cancel {clash === 1 ? 'it' : 'them'}.</p>}
        <div className="mt-4">{upcoming.map((o) => (
          <div key={o.date} className="grid items-start gap-3 border-b py-4 sm:grid-cols-[13rem_1fr_auto]">
            <div><p className="font-semibold">{longDay(o.date)}</p><Toggle label="Open" checked={o.windows.length > 0} onChange={(on) => setOverride(o.date, { windows: on ? [DAY_WINDOW] : [] })} /></div>
            <div className="space-y-3">{o.windows.length > 0 && <Windows label={longDay(o.date)} list={o.windows} onChange={(windows) => setOverride(o.date, { windows })} />}<TextField label="Private note" value={o.note} onChange={(e) => setOverride(o.date, { note: e.target.value })} /></div>
            <IconButton label={`Remove ${longDay(o.date)}`} onClick={() => set({ overrides: a.overrides.filter((x) => x.date !== o.date) })}><Trash2 size={18} /></IconButton>
          </div>
        ))}</div>
      </section>
      <section className="mt-12">
        <h2 className="mb-4 text-2xl">Booking rules</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField label="Notice you need (hours)" hint="The soonest someone can book." value={a.minNoticeHours} onValue={(minNoticeHours) => set({ minNoticeHours })} />
          <NumberField label="How far ahead (days)" hint="The latest date someone can book." min={1} max={365} value={a.maxDaysAhead} onValue={(n) => set({ maxDaysAhead: Math.min(365, Math.round(n)) })} />
          <NumberField label="Break between clients (minutes)" step={5} value={a.buffer} onValue={(buffer) => set({ buffer })} />
          <NumberField label="Most clients per day" min={1} value={a.maxPerDay} onValue={(maxPerDay) => set({ maxPerDay })} />
          <Select label="Offer start times every" value={a.step} onChange={(e) => set({ step: Number(e.target.value) })}>{[15, 30, 60, 120].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : m === 60 ? 'hour' : '2 hours'}</option>)}</Select>
        </div>
      </section>
      <div className="sticky bottom-15 z-20 mt-10 border-t bg-paper py-4 md:bottom-0"><Button disabled={bad || a === availability} onClick={async () => { const sorted = { ...a, weekly: a.weekly.map((w) => [...w].sort((x, y) => x.start - y.start)) }; if (!await attempt(() => saveAvailability(sorted))) return; setA(sorted); toast.success('Hours saved'); }}>Save hours</Button></div>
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
  const copy = async (text: string, msg: string) => { try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error('Could not copy. Select the text and copy it instead.'); } };
  return (
    <div className="max-w-4xl">
      <PageTitle title="Share" />
      <div className="grid gap-10 md:grid-cols-[1fr_16rem]">
        <div className="space-y-6">
          <Select label="Where should the link go?" value={path} onChange={(e) => setPath(e.target.value)}>
            <option value="/">Home page</option><option value="/styles">All styles</option>
            <optgroup label="Category">{categories.filter((c) => live.some((s) => s.categoryId === c.id)).map((c) => <option key={c.id} value={`/styles?category=${c.slug}`}>{c.name}</option>)}</optgroup>
            <optgroup label="One style">{live.map((s) => <option key={s.id} value={`/styles/${s.slug}`}>{s.name}</option>)}</optgroup>
          </Select>
          <Select label="Language" hint="Visitors can switch language on the site. Browsers set to Hungarian open the Hungarian version of either link." value={lang} onChange={(e) => setLang(e.target.value as Lang)}><option value="hu">Hungarian</option><option value="en">English</option></Select>
          <TextField label="Your link" readOnly value={url} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2"><Button onClick={() => copy(url, 'Link copied')}><Copy size={17} />Copy link</Button><Button variant="secondary" onClick={() => shareLink(settings.name, url)}><Share2 size={17} />Share</Button></div>
          <div><p className="mb-1.5 text-sm font-semibold">Caption for a post or message</p><p lang={lang} className="break-words rounded-2xl bg-mist p-4">{caption}</p><Button variant="ghost" size="sm" className="mt-2 -ml-3" onClick={() => copy(caption, 'Caption copied')}><Copy size={16} />Copy caption</Button></div>
        </div>
        <div><div className="rounded-3xl border p-4" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: qr }} /><Button variant="secondary" className="mt-3 w-full" disabled={!qr} onClick={() => download('booking-qr.svg', qr, 'image/svg+xml')}><Download size={17} />Download QR code</Button><p className="mt-2 text-sm text-soft">For a mirror, business card or front door.</p></div>
      </div>
    </div>
  );
}

const CURRENCIES = ['HUF', 'EUR', 'USD', 'CAD', 'GBP', 'GHS', 'NGN', 'KES', 'ZAR', 'XOF', 'AED', 'AUD', 'JMD'];

export function SettingsPage() {
  const { settings, saveSettings } = useStudio();
  const [s, setS] = useState<Settings>(settings);
  const set = (p: Partial<Settings>) => setS({ ...s, ...p });
  const setHu = (p: NonNullable<Settings['hu']>) => set({ hu: { ...s.hu, ...p } });
  const setPolicyHu = (i: number, p: { title?: string; body?: string }) => set({ policies: s.policies.map((x, k) => (k === i ? { ...x, hu: { ...x.hu, ...p } } : x)) });
  const text = (k: 'name' | 'tagline' | 'phone' | 'email' | 'instagram' | 'whatsapp' | 'area' | 'address') => ({ value: s[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });
  const zones = Intl.supportedValuesOf('timeZone');
  const H = 'mb-4 text-2xl';
  return (
    <div className="max-w-3xl space-y-12">
      <div className="mb-6"><PageTitle title="Settings" /></div>
      <section className="space-y-5"><h2 className={H}>Your studio</h2>
        <TextField label="Business name" {...text('name')} /><TextField label="Headline" hint="The big line on your home page." maxLength={70} {...text('tagline')} /><TextArea label="About" rows={3} value={s.about} onChange={(e) => set({ about: e.target.value })} />
        <div className="grid gap-5 sm:grid-cols-2"><TextField label="Phone" type="tel" {...text('phone')} /><TextField label="Email" type="email" {...text('email')} /><TextField label="Instagram" placeholder="@yourname" {...text('instagram')} /><TextField label="WhatsApp" type="tel" placeholder="+36 …" hint="With country code. Adds “send a photo” links to your site." {...text('whatsapp')} /><TextField label="Area" hint="Public, such as a neighborhood or city." {...text('area')} /></div>
        <TextField label="Full address" hint="Clients see this only after you confirm their booking." autoComplete="street-address" {...text('address')} />
        <div className="grid gap-5 sm:grid-cols-2"><Select label="Currency" value={s.currency} onChange={(e) => set({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c} value={c}>{c} ({money(1000, c)})</option>)}</Select><Select label="Time zone" value={s.timeZone} onChange={(e) => set({ timeZone: e.target.value })}>{[...new Set([s.timeZone, ...zones])].map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}</Select></div>
      </section>
      <section className="space-y-5"><h2 className={H}>In Hungarian</h2>
        <TextField label="Headline in Hungarian" lang="hu" maxLength={70} value={s.hu?.tagline ?? ''} onChange={(e) => setHu({ tagline: e.target.value })} /><TextArea label="About in Hungarian" lang="hu" rows={3} value={s.hu?.about ?? ''} onChange={(e) => setHu({ about: e.target.value })} />
        {s.depositType !== 'none' && <TextArea label="How clients pay the deposit, in Hungarian" lang="hu" rows={2} value={s.hu?.depositNote ?? ''} onChange={(e) => setHu({ depositNote: e.target.value })} />}
      </section>
      <section className="space-y-5"><h2 className={H}>Bookings and deposits</h2>
        <Toggle label="Confirm bookings automatically" hint="When off, you approve each request yourself." checked={s.autoConfirm} onChange={(autoConfirm) => set({ autoConfirm })} />
        <div className="grid gap-5 sm:grid-cols-2"><Select label="Deposit" value={s.depositType} onChange={(e) => set({ depositType: e.target.value as Settings['depositType'] })}><option value="none">No deposit</option><option value="percent">Percentage of the price</option><option value="fixed">Fixed amount</option></Select>{s.depositType !== 'none' && <NumberField label={s.depositType === 'percent' ? 'Percent' : `Amount (${s.currency})`} max={s.depositType === 'percent' ? 100 : undefined} value={s.depositValue} onValue={(n) => set({ depositValue: s.depositType === 'percent' ? Math.min(100, n) : n })} />}</div>
        {s.depositType !== 'none' && <TextArea label="How clients pay the deposit" rows={2} value={s.depositNote} onChange={(e) => set({ depositNote: e.target.value })} />}
        <NumberField label="Clients can move or cancel online until (hours before)" hint="If you change this, update your policy wording below too." value={s.cancelNoticeHours} onValue={(cancelNoticeHours) => set({ cancelNoticeHours })} />
      </section>
      <section><h2 className={H}>Policies</h2><div className="space-y-6">
        {s.policies.map((p, i) => <div key={i} className="space-y-3 border-b pb-6"><div className="flex items-end gap-2"><div className="flex-1"><TextField label="Title" value={p.title} onChange={(e) => set({ policies: s.policies.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })} /></div><IconButton label={`Remove ${p.title || 'policy'}`} onClick={() => set({ policies: s.policies.filter((_, k) => k !== i) })}><Trash2 size={18} /></IconButton></div><TextArea label="Wording" rows={2} value={p.body} onChange={(e) => set({ policies: s.policies.map((x, k) => (k === i ? { ...x, body: e.target.value } : x)) })} /><TextField label="Title in Hungarian" lang="hu" value={p.hu?.title ?? ''} onChange={(e) => setPolicyHu(i, { title: e.target.value })} /><TextArea label="Wording in Hungarian" lang="hu" rows={2} value={p.hu?.body ?? ''} onChange={(e) => setPolicyHu(i, { body: e.target.value })} /></div>)}
        <Button variant="secondary" onClick={() => set({ policies: [...s.policies, { title: '', body: '' }] })}><Plus size={18} />Add policy</Button></div>
      </section>
      <div className="sticky bottom-15 z-20 border-t bg-paper py-4 md:bottom-0"><Button disabled={!s.name.trim() || s === settings} onClick={async () => { const clean = { ...s, name: s.name.trim(), policies: s.policies.filter((p) => p.title.trim() && p.body.trim()) }; if (!await attempt(() => saveSettings(clean))) return; setS(clean); toast.success('Settings saved'); }}>Save settings</Button></div>
      <section className="max-w-sm border-t pt-10"><h2 className={H}>Your login</h2><NewPassword /><Button variant="ghost" className="mt-6 -ml-5" onClick={() => auth.signOut()}>Sign out</Button></section>
    </div>
  );
}
