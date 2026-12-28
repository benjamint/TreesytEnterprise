'use client';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { addDays, checkTime, dayState, depositFor, quote, type Now, type TimeWarning } from '@/lib/engine';
import { HAIR, HAIR_CODES, day, duration, longDay, money, time } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useNow } from '@/lib/store';
import { attempt, useStudio } from '@/lib/studio-store';
import type { Client, HairCode, Style } from '@/lib/types';
import { done, useUnsaved } from './studio-kit';
import { PageTitle } from './studio-shell';
import { Button, ButtonLink, Empty, NumberField, Select, TextArea, TextField, Toggle, cx } from './ui';

const QUARTERS = Array.from({ length: 96 }, (_, i) => i * 15);
const WARN: Record<TimeWarning, string> = {
  past: 'This time has already started, so no email goes out.',
  blocked: 'You blocked this time.',
  closed: 'This is outside your open hours.',
  close: 'This leaves less than your usual break before or after another client.',
  full: 'You already have your usual number of clients that day.',
};
/** The cheapest choice, which is what "from" prices show. */
const usual = (list: { id: string; price: number }[]) => [...list].sort((a, b) => a.price - b.price)[0]?.id ?? '';
const choices = (s: Style) => ({ sizeId: usual(s.sizes), lengthId: usual(s.lengths), addOnIds: [] as string[], color: s.tone });

export function NewBooking() {
  const styles = useStudio((s) => s.styles);
  const now = useNow();
  // The calendar passes on the day and time that was pressed.
  const ask = useSearchParams();
  if (!styles.length) return <Empty title="Add a style first"><p>A booking needs a style, so its price and time are known.</p><ButtonLink href="/studio/styles/new" className="mt-4">Add a style</ButtonLink></Empty>;
  const date = ask.get('date') ?? '', start = Number(ask.get('time') || NaN);
  return <Form now={now} date={/^\d{4}-\d{2}-\d{2}$/.test(date) && date >= now.date ? date : now.date} at={QUARTERS.includes(start) ? start : null} />;
}

function Form({ now, date: firstDate, at }: { now: Now; date: string; at: number | null }) {
  const { styles, addOns, settings, availability, bookings, addBooking, deleteBooking } = useStudio();
  const router = useRouter();
  const names = useId();
  const form = useRef<HTMLFormElement>(null);
  const [styleId, setStyleId] = useState((styles.find((s) => s.live) ?? styles[0]).id);
  const style = styles.find((s) => s.id === styleId) ?? styles[0];
  const [sel, setSel] = useState(() => choices(style));
  const [date, setDate] = useState(firstDate);
  const [picked, setPicked] = useState<number | null>(at);
  const [client, setClient] = useState({ name: '', phone: '', email: '', notes: '' });
  const [filled, setFilled] = useState<Client | null>(null);
  const [lang, setLang] = useState<'en' | 'hu'>('hu');
  // Only what she typed over the worked-out numbers.
  const [typed, setTyped] = useState<{ price?: number; deposit?: number; minutes?: number }>({});
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(false);

  const q = quote(style, sel, addOns);
  const price = typed.price ?? q.price, minutes = typed.minutes ?? q.minutes;
  const deposit = Math.min(price, typed.deposit ?? depositFor(price, settings));
  const free = date ? dayState({ date, minutes, availability, bookings, now }).slots : [];
  const start = picked ?? free[0] ?? null;
  const check = (t: number) => checkTime({ date, start: t, minutes, availability, bookings, now });
  const state = date && start !== null ? check(start) : null;
  const other = state?.clash && bookings.find((b) => b.id === state.clash);

  const known = [...new Map(bookings.filter((b) => !b.erasedAt).map((b) => [b.client.name, b])).values()];
  const setName = (name: string) => {
    // Details filled in for one name must not stay behind for another, such as "Anna" on the way to "Anna Kovács".
    const mine = filled && client.phone === filled.phone && client.email === filled.email ? { ...client, phone: '', email: '' } : client;
    const before = !mine.phone && !mine.email ? bookings.find((b) => b.client.name === name) : undefined;
    setFilled(before?.client ?? null);
    setClient({ ...mine, name, ...(before && { phone: before.client.phone, email: before.client.email }) });
    if (before) setLang(before.lang ?? 'en'); else if (mine !== client) setLang('hu');
  };
  const change = (p: Partial<typeof sel>) => { setSel({ ...sel, ...p }); setTyped({}); };

  const last = addDays(now.date, 365), email = client.email.trim(), digits = client.phone.replace(/\D/g, '').length;
  const errors = {
    date: !date ? 'Choose a day.' : date < now.date ? 'Choose today or later.' : date > last ? 'Choose a day within the next year.' : '',
    time: start === null ? 'Choose a time.' : other ? `${other.client.name} is booked ${time(other.start)} to ${time(other.start + other.minutes)}. Choose another time.` : state?.late ? 'This runs past midnight. Start earlier.' : '',
    minutes: minutes >= 15 ? '' : 'Set at least 15 minutes.',
    name: client.name.trim() ? '' : 'Who is it for?',
    phone: !client.phone.trim() || (digits >= 7 && digits <= 15) ? '' : 'Check the phone number.',
    email: !email || /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email) ? '' : 'Check the email address.',
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : '') || undefined;
  useUnsaved(!saved && Object.values(client).some((v) => v.trim()));

  const submit = async () => {
    if (Object.values(errors).some(Boolean) || start === null) {
      setTried(true); toast.error('Something needs a look first.');
      setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
      return;
    }
    let id: string | null = null;
    const who = client.name.trim();
    if (!await attempt(async () => {
      id = await addBooking({
        styleId: style.id, styleName: style.name, sizeName: q.size?.name ?? '', lengthName: q.length?.name ?? '', addOnNames: q.extras.map((x) => x.name),
        hu: { styleName: own(style, 'name', 'hu'), sizeName: q.size ? own(q.size, 'name', 'hu') : '', lengthName: q.length ? own(q.length, 'name', 'hu') : '', addOnNames: q.extras.map((x) => own(x, 'name', 'hu')) },
        color: sel.color, price, deposit, minutes, date, start, client: { name: who, phone: client.phone.trim(), email }, notes: client.notes.trim(), lang,
      });
    })) return;
    if (!id) { toast.error('That time was just taken. Choose another one.'); return; }
    const added = id;
    setSaved(true);
    done(`${who} is booked for ${day(date)}, ${time(start)}`, {
      description: state?.warnings.includes('past') ? undefined : email ? `${who} gets an email with the time${settings.address ? ' and your address' : ''}.` : `No email was given, so let ${who} know yourself.`,
      undo: async () => { if (await attempt(() => deleteBooking(added))) toast.success('Booking removed'); },
    });
    router.push(`/studio/bookings?week=${date}`);
  };

  const H = 'mb-4 text-2xl';
  return (
    <form ref={form} noValidate className="max-w-3xl" onSubmit={(e) => e.preventDefault()}>
      <Link href="/studio/bookings" className="mb-3 inline-flex min-h-11 items-center gap-1 font-medium text-soft hover:text-ink"><ChevronLeft size={18} />Bookings</Link>
      <PageTitle title="Add a booking" intro="For a client who called or wrote to you. It goes straight into your calendar as confirmed." />
      <div className="space-y-12">
        <section className="space-y-5">
          <h2 className={H}>Client</h2>
          <TextField label="Name" list={names} autoComplete="off" maxLength={120} hint="Pick a name you’ve booked before to fill in the rest." value={client.name} onChange={(e) => setName(e.target.value)} error={err('name')} />
          <datalist id={names}>{known.map((b) => <option key={b.id} value={b.client.name} />)}</datalist>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Phone (optional)" type="tel" autoComplete="off" maxLength={40} placeholder="+36 …" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} error={err('phone')} />
            <TextField label="Email (optional)" type="email" autoComplete="off" maxLength={200} hint="With an email, they get a confirmation and a reminder." value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} error={err('email')} />
          </div>
          <Select label="Language for their emails" value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'hu')}><option value="hu">Hungarian</option><option value="en">English</option></Select>
        </section>
        <section className="space-y-5">
          <h2 className={H}>Style</h2>
          <Select label="Style" value={style.id} onChange={(e) => { const s = styles.find((x) => x.id === e.target.value)!; setStyleId(s.id); setSel(choices(s)); setTyped({}); }}>{styles.map((s) => <option key={s.id} value={s.id}>{s.name}{s.live ? '' : ' (hidden)'}</option>)}</Select>
          <div className="grid gap-5 sm:grid-cols-3">
            {style.sizes.length > 0 && <Select label="Size" value={sel.sizeId} onChange={(e) => change({ sizeId: e.target.value })}>{style.sizes.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>}
            {style.lengths.length > 0 && <Select label="Length" value={sel.lengthId} onChange={(e) => change({ lengthId: e.target.value })}>{style.lengths.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>}
            <Select label="Hair color" value={sel.color} onChange={(e) => setSel({ ...sel, color: e.target.value as HairCode })}>{HAIR_CODES.map((k) => <option key={k} value={k}>{HAIR[k].name} ({k})</option>)}</Select>
          </div>
          {addOns.some((a) => style.addOnIds.includes(a.id)) && <fieldset><legend className="text-sm font-semibold">Extras</legend><div className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">{addOns.filter((a) => style.addOnIds.includes(a.id)).map((a) => <Toggle key={a.id} label={a.name} hint={`Adds ${money(a.price, settings.currency)}${a.minutes ? `, ${duration(a.minutes)}` : ''}`} checked={sel.addOnIds.includes(a.id)} onChange={(on) => change({ addOnIds: on ? [...sel.addOnIds, a.id] : sel.addOnIds.filter((x) => x !== a.id) })} />)}</div></fieldset>}
        </section>
        <section className="space-y-5">
          <h2 className={H}>Price and length</h2>
          <p className="-mt-3 text-soft">Worked out from the style. Change them if you agreed something else.</p>
          <div className="grid gap-5 sm:grid-cols-3">
            <NumberField label={`Price (${settings.currency})`} value={price} onValue={(n) => setTyped({ ...typed, price: Math.round(n) })} />
            {settings.depositType !== 'none' && <NumberField label={`Deposit (${settings.currency})`} hint="Put 0 for no deposit." max={price} value={deposit} onValue={(n) => setTyped({ ...typed, deposit: Math.round(n) })} />}
            <NumberField label="Time (minutes)" hint={duration(minutes)} step={15} value={minutes} onValue={(n) => setTyped({ ...typed, minutes: Math.round(n) })} error={err('minutes')} />
          </div>
        </section>
        <section className="space-y-5">
          <h2 className={H}>When</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Day" type="date" min={now.date} max={last} value={date} onChange={(e) => { setDate(e.target.value); setPicked(null); }} error={err('date')} />
            <Select label="Start time" value={start ?? ''} error={err('time') || (other ? errors.time : undefined)} onChange={(e) => setPicked(Number(e.target.value))}>
              {start === null && <option value="">Choose a time</option>}
              {QUARTERS.map((t) => <option key={t} value={t} disabled={t !== start && !!date && !!check(t).clash}>{time(t)}{date && check(t).clash ? ' (booked)' : ''}</option>)}
            </Select>
          </div>
          {date && !errors.date && <div><p className="text-sm font-semibold">{free.length ? `Free on ${longDay(date)}` : `No free times in your open hours on ${longDay(date)}`}</p>
            {free.length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{free.map((t) => <button key={t} type="button" aria-pressed={t === start} onClick={() => setPicked(t)} className="min-h-11 min-w-18 rounded-xl border border-ink/20 px-3 font-semibold tabular-nums hover:border-ink aria-pressed:border-wine aria-pressed:bg-wine aria-pressed:text-white">{time(t)}</button>)}</div>
              : <p className="mt-1 text-sm text-soft">You can still pick any start time above that isn&apos;t booked.</p>}</div>}
          {state && !errors.time && state.warnings.length > 0 && <div role="status" className="rounded-2xl bg-honey-pale p-4">{state.warnings.map((w) => <p key={w}>{WARN[w]}</p>)}<p className="mt-1 font-semibold">You can still add it.</p></div>}
          <TextArea label="Notes (optional)" hint="Only you see these. Don’t write down health details, such as allergies." rows={3} maxLength={2000} value={client.notes} onChange={(e) => setClient({ ...client, notes: e.target.value })} />
        </section>
      </div>
      <p className="mt-8 text-sm text-soft">Tell the client you’re saving their details for this appointment. With an email, they also get a link to your <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-wine underline underline-offset-4">privacy notice</a>.</p>
      <div className="sticky bottom-15 z-20 mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t bg-paper py-3 md:bottom-0 md:py-4">
        <p role="status" className={cx('w-full text-sm sm:order-1 sm:w-auto', !errors.date && !errors.time && 'font-semibold')}>{!errors.date && !errors.time && start !== null ? `${day(date)}, ${time(start)} – ${time(start + minutes)}, ${money(price, settings.currency)}` : errors.date || errors.time}</p>
        <Button onClick={submit}>Add booking</Button>
      </div>
    </form>
  );
}
