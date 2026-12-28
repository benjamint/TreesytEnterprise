'use client';
import { Ban, ChevronLeft, ChevronRight, Mail, MessageCircle, Phone, Plus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { addDays, daysBetween, holdsSlot, isDayOff, startOfWeek, windowsFor, type Now } from '@/lib/engine';
import { HAIR, day, duration, longDay, money, time } from '@/lib/format';
import { useNow } from '@/lib/store';
import { attempt, inspirationUrl, useStudio } from '@/lib/studio-store';
import type { Booking, BookingStatus } from '@/lib/types';
import { AddDialog, BlockDialog, UnblockDialog, blocksOn, type BlockStart, type Blocked } from './studio-block';
import { done, missingSetup, overlaps, whatsAppNumber } from './studio-kit';
import { PageTitle } from './studio-shell';
import { TimePicker, type Slot } from './time-picker';
import { Button, ButtonLink, Dialog, Empty, IconButton, StatusTag, TextField, cx } from './ui';

const byTime = (a: Booking, b: Booking) => a.date.localeCompare(b.date) || a.start - b.start;

/** Anything inside becomes quick actions under the booking. */
function Row({ b, onOpen, showDate = true, children }: { b: Booking; onOpen: (id: string) => void; showDate?: boolean; children?: React.ReactNode }) {
  const currency = useStudio((s) => s.settings.currency);
  return (
    <div className="border-b last:border-0">
    <button type="button" onClick={() => onOpen(b.id)} className="flex w-full items-center gap-4 rounded-xl py-3.5 text-left hover:bg-mist sm:px-3">
      <span className="w-20 shrink-0 text-sm">{showDate && <span className="block font-semibold">{day(b.date, { month: 'short', day: 'numeric' })}</span>}<span className={showDate ? 'text-soft' : 'text-base font-semibold'}>{time(b.start)}</span></span>
      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{b.client.name}</span><span className="block truncate text-sm text-soft">{b.styleName}, {duration(b.minutes)}</span></span>
      <span className="hidden font-semibold tabular-nums sm:block">{money(b.price, currency)}</span>
      <StatusTag status={b.status} />
    </button>
    {children && <div className="flex flex-wrap gap-2 pb-4 pl-24 sm:pl-27">{children}</div>}
    </div>
  );
}

function Inspiration({ name }: { name: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let on = true; inspirationUrl(name).then((u) => { if (on) setSrc(u); }, () => {}); return () => { on = false; }; }, [name]);
  return src ? <img src={src} alt="Client's inspiration" className="max-h-72 rounded-xl" /> : <span className="block size-40 rounded-xl bg-mist" />;
}

/** Answers a booking, says what happens next and offers Undo. */
function useAnswer() {
  const { settings, setStatus } = useStudio();
  const now = useNow();
  return async (b: Booking, status: BookingStatus) => {
    const before = b.status, who = b.client.name;
    if (!await attempt(() => setStatus(b.id, status))) return false;
    const past = hasStarted(b, now);
    const [message, news] = {
      confirmed: [before === 'cancelled' ? 'Booking is back on' : 'Booking confirmed', `${who} gets an email with the time${settings.address ? ' and your address' : ''}.${b.deposit > 0 ? ' Open the booking to send payment details for the deposit.' : ''}`],
      cancelled: [before === 'pending' ? 'Request declined' : 'Booking cancelled', `${who} gets an email. The time is open for others again.`],
      completed: ['Marked as completed', ''], no_show: ['Marked as a no-show', ''], pending: ['Back to a request', ''],
    }[status];
    const undo = async () => { if (await attempt(() => setStatus(b.id, before))) toast.success('Undone'); };
    const told = !news || b.client.email ? news : `There’s no email for ${who}, so let them know yourself.${status === 'cancelled' ? ' The time is open for others again.' : ''}`;
    done(message, { description: past ? undefined : told || undefined, undo });
    return true;
  };
}
const hasStarted = (b: Booking, now: Now) => b.date < now.date || (b.date === now.date && b.start <= now.minutes);

const LINK = 'inline-flex min-h-11 min-w-0 items-center gap-2 font-semibold text-wine';

function BookingDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { bookings, settings, moveBooking } = useStudio();
  const now = useNow();
  const answer = useAnswer();
  const [step, setStep] = useState<'view' | 'move' | 'cancel'>('view');
  const [slot, setSlot] = useState<Slot | null>(null);
  const b = bookings.find((x) => x.id === id);
  if (!b) return null;
  const started = hasStarted(b, now), pending = b.status === 'pending', who = b.client.name;
  const update = async (status: BookingStatus) => { if (await answer(b, status)) onClose(); };
  const mail = !!b.client.email, tell = `There’s no email for ${who}, so let them know yourself.`;
  const wa = whatsAppNumber(b.client.phone, settings.timeZone);
  const deposit = money(b.deposit, settings.currency);
  const ask = b.lang === 'hu'
    ? `Szia! A foglalásodat megerősítettem: ${longDay(b.date, 'hu')}, ${time(b.start)}. A foglaló összege ${deposit}. Fizetési adatok: `
    : `Hi! Your booking is confirmed: ${longDay(b.date)}, ${time(b.start)}. The deposit is ${deposit}. Payment details: `;
  const gone = b.status === 'cancelled' && bookings.some((x) => holdsSlot(x) && overlaps(b, x));
  const help = pending ? (started ? 'This time has already passed. Say how it went, or decline to clear the request.' : `${who} is waiting for your answer. ${mail ? `Confirming sends an email with the time${settings.address ? ' and your address' : ''}.` : tell}`)
    : b.status === 'confirmed' ? (started ? 'When the appointment is over, mark how it went.' : mail ? 'If you move or cancel this, the client gets an email.' : `If you move or cancel this, tell ${who} yourself. There’s no email to write to.`)
      : b.erasedAt ? 'This client’s details were deleted.' : b.status === 'cancelled' ? (started ? '' : gone ? 'Another booking has this time now, so this one can’t be put back.' : 'Cancelled by mistake? You can put it back.')
        : 'Pressed the wrong one? You can change it.';
  return (
    <Dialog open wide onClose={onClose} title={step === 'move' ? 'Move appointment' : step === 'cancel' ? (pending ? 'Decline this request?' : 'Cancel this booking?') : who}>
      {step === 'move' && (
        <>
          <p className="-mt-2 mb-5 text-soft">{who} is booked for {longDay(b.date)} at {time(b.start)}. Pick a new day and time that suits you both. {mail ? `${who} gets an email once you move it.` : tell}</p>
          <TimePicker minutes={b.minutes} ignoreId={b.id} value={slot} onPick={setSlot} />
          <div className="mt-6 flex flex-wrap gap-2">
            <Button disabled={!slot} onClick={async () => {
              if (!slot) return;
              let free = false;
              if (!await attempt(async () => { free = await moveBooking(b.id, slot.date, slot.start); })) return;
              if (!free) { setSlot(null); toast.error('That time was just taken. Pick another one.'); return; }
              done(`Moved to ${day(slot.date)}, ${time(slot.start)}`, { description: `${mail ? `${who} gets an email with the new time.` : tell}${pending ? ' It’s still a request, so remember to confirm it.' : ''}` }); onClose();
            }}>{slot ? `Move to ${day(slot.date)}, ${time(slot.start)}` : 'Choose a time'}</Button>
            <Button variant="ghost" onClick={() => { setSlot(null); setStep('view'); }}>Back</Button>
          </div>
        </>
      )}
      {step === 'cancel' && (
        <>
          <p className="font-semibold">{who}, {longDay(b.date)} at {time(b.start)}</p>
          <p className="mt-2 text-soft">{started ? 'The time has passed, so no email goes out.' : `${mail ? `${who} gets an email saying ${pending ? 'you can’t take it' : 'it’s cancelled'}, and the time` : `${tell} The time`} opens up for other clients. If another time could work, move it instead.`}</p>
          <div className="mt-6 flex flex-wrap gap-2"><Button variant="danger" onClick={() => update('cancelled')}>{pending ? 'Decline request' : 'Cancel booking'}</Button>{!started && <Button variant="secondary" onClick={() => setStep('move')}>Move instead</Button>}<Button variant="ghost" onClick={() => setStep('view')}>Keep it</Button></div>
        </>
      )}
      {step === 'view' && (
        <>
          <div className="flex flex-wrap items-center gap-3"><StatusTag status={b.status} /><span className="font-semibold">{longDay(b.date)}, {time(b.start)} – {time(b.start + b.minutes)}</span></div>
          <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 border-y py-4 sm:gap-x-8 sm:gap-y-4 [&_dd]:font-medium [&_dt]:text-sm [&_dt]:text-soft">
            <div><dt>Style</dt><dd>{b.styleName}</dd></div>
            <div><dt>Options</dt><dd>{[b.sizeName, b.lengthName, `${HAIR[b.color].name} (${b.color})`, ...b.addOnNames].filter(Boolean).join(', ')}</dd></div>
            <div><dt>Total</dt><dd>{money(b.price, settings.currency)}{b.deposit > 0 && `, ${deposit} deposit`}</dd></div>
            <div><dt>Reference</dt><dd>{b.ref}</dd></div>
            {b.lang && <div><dt>Client&apos;s language</dt><dd>{b.lang === 'hu' ? 'Hungarian' : 'English'}</dd></div>}
            {b.notes && <div className="col-span-2"><dt>Notes</dt><dd className="whitespace-pre-wrap">{b.notes}</dd></div>}
            {b.photo && <div className="col-span-2"><dt className="mb-1">Photo from the client</dt><dd><Inspiration name={b.photo} /></dd></div>}
          </dl>
          <div className="mt-3 flex flex-wrap gap-x-5">
            {b.client.phone && <a href={`tel:${b.client.phone.replace(/[^+\d]/g, '')}`} className={LINK}><Phone size={17} className="shrink-0" />{b.client.phone}</a>}
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={LINK}><MessageCircle size={17} className="shrink-0" />WhatsApp</a>}
            {mail && <a href={`mailto:${b.client.email}`} className={LINK}><Mail size={17} className="shrink-0" /><span className="truncate">{b.client.email}</span></a>}
            {!b.client.phone && !mail && <p className="py-2 text-soft">{b.erasedAt ? 'The contact details were deleted.' : 'No phone or email was given.'}</p>}
          </div>
          {b.status === 'confirmed' && !started && b.deposit > 0 && (wa || mail) && (
            <div className="mt-4 rounded-2xl bg-mist p-4"><p className="font-semibold">Deposit: {deposit}</p><p className="mt-0.5 text-sm text-soft">The site doesn&apos;t take payments. Send your payment details; the message is started for you.</p>
              <div className="mt-1 flex flex-wrap gap-x-5">{wa && <a href={`https://wa.me/${wa}?text=${encodeURIComponent(ask)}`} target="_blank" rel="noreferrer" className={LINK}>Ask on WhatsApp</a>}{mail && <a href={`mailto:${b.client.email}?subject=${encodeURIComponent(`${b.lang === 'hu' ? 'Foglaló' : 'Deposit'} (${b.ref})`)}&body=${encodeURIComponent(ask)}`} className={LINK}>Ask by email</a>}</div></div>
          )}
          {pending && !started && mail && !settings.address && <p className="mt-4 rounded-2xl bg-honey-pale p-4">Your address isn&apos;t in Settings yet, so the confirmation email can&apos;t tell {who} where to come. <Link href="/studio/settings#studio" className="font-semibold underline">Add it first</Link></p>}
          {/* Always in reach, however long the booking is. */}
          <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 border-t bg-paper px-5 py-4 sm:-mx-7 sm:-mb-7 sm:px-7 sm:pb-7">
          {help && <p className="mb-3 text-sm text-soft sm:text-base">{help}</p>}
          <div className="flex flex-wrap gap-2">
            {pending && !started && <Button onClick={() => update('confirmed')}>Confirm</Button>}
            {holdsSlot(b) && started && <><Button onClick={() => update('completed')}>Completed</Button><Button variant="secondary" onClick={() => update('no_show')}>Didn&apos;t show up</Button></>}
            {b.status === 'completed' && <Button variant="secondary" onClick={() => update('no_show')}>Change to no-show</Button>}
            {b.status === 'no_show' && <Button variant="secondary" onClick={() => update('completed')}>Change to completed</Button>}
            {b.status === 'cancelled' && !started && !gone && !b.erasedAt && <Button variant="secondary" onClick={() => update('confirmed')}>Put back and confirm</Button>}
            {holdsSlot(b) && <><Button variant="secondary" onClick={() => setStep('move')}>Move</Button><Button variant="danger" onClick={() => setStep('cancel')}>{pending ? 'Decline' : 'Cancel booking'}</Button></>}
          </div>
          </div>
        </>
      )}
    </Dialog>
  );
}

const NOTE = 'rounded-2xl bg-mist p-5 text-soft';

export function Today() {
  const { bookings, settings, availability, styles } = useStudio();
  const now = useNow();
  const answer = useAnswer();
  const [open, setOpen] = useState<string | null>(null);
  const today = bookings.filter((b) => b.date === now.date && b.status !== 'cancelled').sort(byTime);
  const requests = bookings.filter((b) => b.status === 'pending').sort(byTime);
  const next = bookings.filter((b) => b.date > now.date && b.status === 'confirmed').sort(byTime).slice(0, 5);
  const over = bookings.filter((b) => b.status === 'confirmed' && (b.date < now.date || (b.date === now.date && b.start + b.minutes <= now.minutes))).sort(byTime);
  const week = startOfWeek(now.date), weekEnd = addDays(week, 6);
  const booked = bookings.filter((b) => b.date >= week && b.date <= weekEnd && ['confirmed', 'completed'].includes(b.status));
  const hours = windowsFor(now.date, availability);
  const setup = missingSetup(settings, styles.some((s) => s.live));
  return (
    <>
      <PageTitle title={longDay(now.date)} intro={<>{hours.length ? `Open ${hours.map((w) => `${time(w.start)} to ${time(w.end)}`).join(' and ')}.` : isDayOff(now.date, availability) ? 'You blocked today.' : 'The studio is closed today.'} {booked.length ? `This week: ${booked.length} ${booked.length === 1 ? 'appointment' : 'appointments'} worth ${money(booked.reduce((n, b) => n + b.price, 0), settings.currency)}.` : 'Nothing confirmed this week yet.'}</>}><ButtonLink href="/studio/bookings/new"><Plus size={18} />Add booking</ButtonLink></PageTitle>
      {setup.length > 0 && (
        <section className="mb-10 rounded-3xl bg-honey-pale p-5 md:p-6">
          <h2 className="text-xl">Finish setting up</h2>
          <ul className="mt-2 divide-y divide-ink/10">{setup.map((x) => <li key={x.title}><Link href={x.href} className="group flex items-center justify-between gap-4 py-3"><span><span className="block font-semibold group-hover:underline">{x.title}</span><span className="block text-sm">{x.text}</span></span><ChevronRight size={20} aria-hidden className="shrink-0" /></Link></li>)}</ul>
        </section>
      )}
      <div className="grid gap-10 lg:grid-cols-2">
        <section className={cx('min-w-0', !requests.length && !over.length && 'order-last')}>
          <h2 className="text-2xl">Requests to answer</h2>
          {requests.length ? <><p className="mb-1 mt-1 text-soft">These clients are waiting to hear from you.</p>{requests.map((b) => <Row key={b.id} b={b} onOpen={setOpen}>{!hasStarted(b, now) && <Button size="sm" aria-label={`Confirm ${b.client.name}`} onClick={() => answer(b, 'confirmed')}>Confirm</Button>}<Button size="sm" variant="secondary" aria-label={`Details for ${b.client.name}`} onClick={() => setOpen(b.id)}>Details</Button></Row>)}</> : <p className={cx(NOTE, 'mt-3')}>You&apos;re all caught up. New requests show up here, and you get an email.</p>}
          {over.length > 0 && <><h2 className="mt-10 text-2xl">How did it go?</h2><p className="mb-1 mt-1 text-soft">These appointments are over. Mark them to keep your records right.</p>{over.map((b) => <Row key={b.id} b={b} onOpen={setOpen}><Button size="sm" aria-label={`${b.client.name}: completed`} onClick={() => answer(b, 'completed')}>Completed</Button><Button size="sm" variant="secondary" aria-label={`${b.client.name}: didn't show up`} onClick={() => answer(b, 'no_show')}>Didn&apos;t show up</Button></Row>)}</>}
        </section>
        <section className="min-w-0">
          <h2 className="mb-3 text-2xl">In the chair today</h2>
          {today.length ? today.map((b) => <Row key={b.id} b={b} onOpen={setOpen} showDate={false} />) : <p className={NOTE}>No appointments today.</p>}
          <h2 className="mb-3 mt-10 text-2xl">Coming up</h2>
          {next.length ? <>{next.map((b) => <Row key={b.id} b={b} onOpen={setOpen} />)}<Link href="/studio/bookings" className="mt-2 inline-flex min-h-11 items-center font-semibold text-wine underline underline-offset-4">See the whole calendar</Link></> : <p className={NOTE}>Nothing confirmed yet. <Link href="/studio/share" className="font-semibold text-wine underline">Share your booking link</Link></p>}
        </section>
      </div>
      <BookingDialog key={open} id={open} onClose={() => setOpen(null)} />
    </>
  );
}

const TABS = [['upcoming', 'Upcoming', 'No upcoming bookings. Share your link to get some.'], ['pending', 'Requests', 'No requests waiting. New ones show up here, and you get an email.'], ['past', 'Past', 'Appointments show up here once they are over.'], ['cancelled', 'Cancelled', 'Nothing has been cancelled.']] as const;

export function Bookings() {
  const { bookings } = useStudio();
  const now = useNow();
  const [view, setView] = useState<'week' | 'list'>('week');
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('upcoming');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState<BlockStart | null>(null);
  const [blocking, setBlocking] = useState<BlockStart | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const inTab = (b: Booking) => tab === 'cancelled' ? b.status === 'cancelled' : tab === 'pending' ? b.status === 'pending'
    : tab === 'upcoming' ? b.date >= now.date && holdsSlot(b) : b.status !== 'cancelled' && (b.date < now.date || !holdsSlot(b));
  const list = bookings.filter(inTab).filter((b) => `${b.client.name} ${b.client.phone} ${b.client.email} ${b.styleName} ${b.ref}`.toLowerCase().includes(q.trim().toLowerCase())).sort(byTime);
  if (tab === 'past' || tab === 'cancelled') list.reverse();
  const waiting = bookings.filter((b) => b.status === 'pending').length;
  const seg = 'min-h-11 rounded-full px-5 font-semibold aria-pressed:bg-ink aria-pressed:text-white';
  return (
    <>
      <PageTitle title="Bookings" intro={view === 'week' ? 'Press a booking to answer, move or cancel it. Press an empty time to add a booking or block it.' : 'Press a booking to answer, move or cancel it.'}><div className="flex flex-wrap items-center gap-3"><ButtonLink href="/studio/bookings/new"><Plus size={18} />Add booking</ButtonLink><Button variant="secondary" onClick={() => setBlocking({ date: now.date })}><Ban size={17} />Block time</Button><div className="rounded-full bg-mist" role="group" aria-label="View"><button type="button" className={seg} aria-pressed={view === 'week'} onClick={() => setView('week')}>Calendar</button><button type="button" className={seg} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button></div></div></PageTitle>
      {view === 'week' ? <Week onOpen={setOpen} onAdd={setAdding} onBlocked={setBlocked} /> : (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="no-bar flex max-w-full overflow-x-auto" role="group" aria-label="Filter">{TABS.map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={cx(seg, 'shrink-0')}>{l}{k === 'pending' && waiting > 0 && ` (${waiting})`}</button>)}</div>
            <div className="w-full sm:w-72"><TextField label="Search" type="search" placeholder="Client, style or reference" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          {list.length ? list.map((b) => <Row key={b.id} b={b} onOpen={setOpen} />) : (q ? <Empty title={`No bookings match “${q}”`}>Check the spelling, or look under another tab. <Button variant="ghost" onClick={() => setQ('')}>Clear search</Button></Empty> : <Empty title="Nothing here">{TABS.find(([k]) => k === tab)![2]}</Empty>)}
        </>
      )}
      <BookingDialog key={open} id={open} onClose={() => setOpen(null)} />
      {adding && <AddDialog at={adding} onBlock={() => { setBlocking(adding); setAdding(null); }} onClose={() => setAdding(null)} />}
      {blocking && <BlockDialog at={blocking} onClose={() => setBlocking(null)} />}
      {blocked && <UnblockDialog blocked={blocked} onClose={() => setBlocked(null)} />}
    </>
  );
}

const HATCH = 'repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--color-ink) 9%, transparent) 6px 8px)';

function Week({ onOpen, onAdd, onBlocked }: { onOpen: (id: string) => void; onAdd: (at: BlockStart) => void; onBlocked: (b: Blocked) => void }) {
  const { bookings, availability } = useStudio();
  const now = useNow();
  // After adding a booking, open on its week.
  const params = useSearchParams();
  const [offset, setOffset] = useState(() => { const d = params.get('week') ?? ''; return /^\d{4}-\d{2}-\d{2}$/.test(d) ? daysBetween(startOfWeek(now.date), startOfWeek(d)) / 7 : 0; });
  const first = addDays(startOfWeek(now.date), offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const shown = bookings.filter((b) => b.date >= first && b.date <= days[6] && b.status !== 'cancelled').sort(byTime);
  const noteOf = (d: string) => availability.overrides.find((o) => o.date === d)?.note || 'Blocked';
  // Blocked hours count too, so blocking doesn't change the height of the calendar.
  const wins = days.flatMap((d) => [...windowsFor(d, availability), ...blocksOn(d, availability).flatMap((b) => b.hours ?? [])]);
  const from = Math.floor(Math.min(540, ...wins.map((w) => w.start), ...shown.map((b) => b.start)) / 60);
  const to = Math.ceil(Math.max(1020, ...wins.map((w) => w.end), ...shown.map((b) => b.start + b.minutes)) / 60);
  const px = (m: number) => ((m - from * 60) / 60) * 48;
  const color = { pending: 'bg-honey-pale border-honey', confirmed: 'bg-blush border-wine', completed: 'bg-mist border-soft', no_show: 'bg-mist border-line text-soft', cancelled: '' };
  const key = [['bg-honey-pale border-honey', 'Request to answer'], ['bg-blush border-wine', 'Confirmed'], ['bg-mist border-soft', 'Completed'], ['bg-mist border-line', 'No-show']];
  return (
    <>
      <div className="mb-4 flex items-center gap-1">
        <IconButton label="Previous week" onClick={() => setOffset(offset - 1)}><ChevronLeft /></IconButton><IconButton label="Next week" onClick={() => setOffset(offset + 1)}><ChevronRight /></IconButton>
        <h2 className="ml-2 text-xl" aria-live="polite">{day(first, { month: 'short', day: 'numeric' })} – {day(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}</h2>
        {offset !== 0 && <Button size="sm" variant="ghost" onClick={() => setOffset(0)}>This week</Button>}
      </div>
      <div className="md:hidden">
        {days.map((d) => { const list = shown.filter((b) => b.date === d); return (
          <section key={d} className="border-t py-3"><div className="flex min-h-9 items-center justify-between gap-3"><h3 className={cx('text-base', d === now.date && 'text-wine')}>{longDay(d)}</h3>{d >= now.date && <Button size="sm" variant="ghost" aria-label={`Add on ${longDay(d)}`} onClick={() => onAdd({ date: d })}><Plus size={16} />Add</Button>}</div>{blocksOn(d, availability).map((b) => <button key={b.hours?.start ?? 'day'} type="button" onClick={() => onBlocked(b)} className="my-1.5 flex min-h-11 w-full items-center gap-2.5 rounded-xl bg-mist px-3 py-2 text-left text-sm" style={{ backgroundImage: HATCH }}><Ban size={16} className="shrink-0" /><span className="font-semibold">{b.hours ? `${time(b.hours.start)} – ${time(b.hours.end)}` : 'All day'}</span><span className="min-w-0 truncate">{noteOf(d)}</span></button>)}{list.length ? list.map((b) => <Row key={b.id} b={b} onOpen={onOpen} showDate={false} />) : !isDayOff(d, availability) && <p className="py-1 text-sm text-soft">{windowsFor(d, availability).length ? 'Open, nothing booked' : 'Closed'}</p>}</section>
        ); })}
      </div>
      <div className="hidden overflow-hidden rounded-2xl border md:block">
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] border-b">
          <span />{days.map((d) => <button key={d} type="button" disabled={d < now.date} title={d < now.date ? undefined : 'Add a booking or block this day'} aria-label={`Add on ${longDay(d)}`} onClick={() => onAdd({ date: d })} className={cx('group flex items-center justify-between border-l px-2 py-2.5 text-left text-sm', d === now.date ? 'bg-wine text-white' : 'enabled:hover:bg-mist')}><span><span className="font-semibold">{day(d, { weekday: 'short' })}</span> {Number(d.slice(8))}</span><Plus size={15} aria-hidden className="opacity-0 group-enabled:group-hover:opacity-100 group-focus-visible:opacity-100" /></button>)}
        </div>
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)]" style={{ height: px(to * 60) }}>
          <div className="relative">{Array.from({ length: to - from - 1 }, (_, i) => <span key={i} className="absolute right-2 -translate-y-1/2 text-xs text-soft" style={{ top: (i + 1) * 48 }}>{time((from + i + 1) * 60)}</span>)}</div>
          {days.map((d) => (
            <div key={d} className="relative border-l bg-mist">
              {windowsFor(d, availability).map((w) => <div key={w.start} title={d >= now.date ? 'Press to add a booking or block' : undefined} className={cx('absolute inset-x-0 bg-paper', d >= now.date && 'cursor-pointer')} onClick={d >= now.date ? (e) => onAdd({ date: d, start: w.start + Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / 24) * 30 }) : undefined} style={{ top: px(w.start), height: px(w.end) - px(w.start), backgroundImage: 'linear-gradient(var(--color-line) 1px, transparent 1px)', backgroundSize: '100% 48px' }} />)}
              {blocksOn(d, availability).map((b) => { const h = b.hours ?? { start: from * 60, end: to * 60 }; return <button key={h.start} type="button" onClick={() => onBlocked(b)} aria-label={`${b.hours ? `${time(h.start)} to ${time(h.end)}` : 'All day'}, ${longDay(d)}: ${noteOf(d)}`} className="absolute inset-x-0 flex items-start gap-1.5 overflow-hidden bg-mist px-2 py-1.5 text-left text-xs font-semibold hover:brightness-95" style={{ top: px(h.start), height: px(h.end) - px(h.start), backgroundImage: HATCH }}><Ban size={13} className="mt-0.5 shrink-0" /><span className="min-w-0 break-words">{noteOf(d)}</span></button>; })}
              {shown.filter((b) => b.date === d).map((b) => (
                <button key={b.id} type="button" onClick={() => onOpen(b.id)} className={cx('absolute inset-x-1 flex flex-col items-start overflow-hidden rounded-lg border-l-4 px-2 py-1.5 text-left text-xs leading-snug hover:brightness-95', color[b.status])} style={{ top: px(b.start), height: px(b.start + b.minutes) - px(b.start) - 2 }}>
                  <span className="block font-bold">{time(b.start)}</span><span className="block font-semibold">{b.client.name}</span><span className="block">{b.styleName}</span>
                </button>
              ))}
              {d === now.date && now.minutes > from * 60 && now.minutes < to * 60 && <span aria-hidden className="absolute inset-x-0 border-t-2 border-alert" style={{ top: px(now.minutes) }} />}
            </div>
          ))}
        </div>
      </div>
      <ul aria-label="Colors in the calendar" className="mt-4 hidden flex-wrap gap-x-6 gap-y-2 text-sm text-soft md:flex">
        {key.map(([c, l]) => <li key={l} className="flex items-center gap-2"><span aria-hidden className={cx('h-4 w-5 rounded border-l-4', c)} />{l}</li>)}
        <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-5 rounded bg-mist" style={{ backgroundImage: HATCH }} />Blocked by you</li><li className="flex items-center gap-2"><span aria-hidden className="h-4 w-5 rounded border bg-paper" />Open</li><li className="flex items-center gap-2"><span aria-hidden className="h-4 w-5 rounded bg-mist" />Closed</li>
      </ul>
    </>
  );
}
