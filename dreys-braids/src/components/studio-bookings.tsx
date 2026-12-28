'use client';
import { Ban, ChevronLeft, ChevronRight, Mail, Phone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { addDays, holdsSlot, isDayOff, startOfWeek, windowsFor } from '@/lib/engine';
import { HAIR, day, duration, longDay, money, time } from '@/lib/format';
import { useNow } from '@/lib/store';
import { attempt, inspirationUrl, useStudio } from '@/lib/studio-store';
import type { Booking, BookingStatus } from '@/lib/types';
import { BlockDialog, UnblockDialog, blocksOn, type BlockStart, type Blocked } from './studio-block';
import { PageTitle } from './studio-shell';
import { TimePicker, type Slot } from './time-picker';
import { Button, Dialog, Empty, IconButton, StatusTag, TextField, cx } from './ui';

const byTime = (a: Booking, b: Booking) => a.date.localeCompare(b.date) || a.start - b.start;

function Row({ b, onOpen, showDate = true }: { b: Booking; onOpen: (id: string) => void; showDate?: boolean }) {
  const currency = useStudio((s) => s.settings.currency);
  return (
    <button type="button" onClick={() => onOpen(b.id)} className="flex w-full items-center gap-4 border-b py-3.5 text-left last:border-0 hover:bg-mist sm:px-3">
      <span className="w-20 shrink-0 text-sm">{showDate && <span className="block font-semibold">{day(b.date, { month: 'short', day: 'numeric' })}</span>}<span className={showDate ? 'text-soft' : 'text-base font-semibold'}>{time(b.start)}</span></span>
      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{b.client.name}</span><span className="block truncate text-sm text-soft">{b.styleName}, {duration(b.minutes)}</span></span>
      <span className="hidden font-semibold tabular-nums sm:block">{money(b.price, currency)}</span>
      <StatusTag status={b.status} />
    </button>
  );
}

function Inspiration({ name }: { name: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let on = true; inspirationUrl(name).then((u) => { if (on) setSrc(u); }, () => {}); return () => { on = false; }; }, [name]);
  return src ? <img src={src} alt="Client's inspiration" className="max-h-72 rounded-xl" /> : <span className="block size-40 rounded-xl bg-mist" />;
}

function BookingDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { bookings, settings, setStatus, moveBooking } = useStudio();
  const now = useNow();
  const [moving, setMoving] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);
  const b = bookings.find((x) => x.id === id);
  const close = () => { setMoving(false); setSlot(null); onClose(); };
  if (!b) return null;
  const started = b.date < now.date || (b.date === now.date && b.start <= now.minutes);
  const update = async (status: BookingStatus, msg: string) => {
    const before = b.status;
    if (!await attempt(() => setStatus(b.id, status))) return;
    toast.success(msg, { action: { label: 'Undo', onClick: () => void attempt(() => setStatus(b.id, before)) } });
    close();
  };
  return (
    <Dialog open wide onClose={close} title={moving ? 'Move appointment' : b.client.name}>
      {moving ? (
        <>
          <TimePicker minutes={b.minutes} ignoreId={b.id} value={slot} onPick={setSlot} />
          <div className="mt-6 flex gap-2">
            <Button disabled={!slot} onClick={async () => {
              if (!slot) return;
              let free = false;
              if (!await attempt(async () => { free = await moveBooking(b.id, slot.date, slot.start); })) return;
              if (!free) { setSlot(null); toast.error('That time is no longer free.'); return; }
              toast.success('Appointment moved'); close();
            }}>{slot ? `Move to ${day(slot.date)}, ${time(slot.start)}` : 'Choose a time'}</Button>
            <Button variant="ghost" onClick={() => setMoving(false)}>Back</Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3"><StatusTag status={b.status} /><span className="font-semibold">{longDay(b.date)}, {time(b.start)} – {time(b.start + b.minutes)}</span></div>
          <dl className="mt-5 grid gap-x-8 gap-y-4 border-y py-5 sm:grid-cols-2 [&_dd]:font-medium [&_dt]:text-sm [&_dt]:text-soft">
            <div><dt>Style</dt><dd>{b.styleName}</dd></div>
            <div><dt>Options</dt><dd>{[b.sizeName, b.lengthName, `${HAIR[b.color].name} (${b.color})`, ...b.addOnNames].filter(Boolean).join(', ')}</dd></div>
            <div><dt>Total</dt><dd>{money(b.price, settings.currency)}{b.deposit > 0 && `, ${money(b.deposit, settings.currency)} deposit`}</dd></div>
            <div><dt>Reference</dt><dd>{b.ref}</dd></div>
            {b.lang && <div><dt>Booked in</dt><dd>{b.lang === 'hu' ? 'Hungarian' : 'English'}</dd></div>}
            {b.notes && <div className="sm:col-span-2"><dt>Notes</dt><dd className="whitespace-pre-wrap">{b.notes}</dd></div>}
            {b.photo && <div className="sm:col-span-2"><dt className="mb-1">Inspiration</dt><dd><Inspiration name={b.photo} /></dd></div>}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={`tel:${b.client.phone.replace(/[^+\d]/g, '')}`} className="inline-flex min-h-11 items-center gap-2 pr-4 font-semibold text-wine"><Phone size={17} />{b.client.phone}</a>
            <a href={`mailto:${b.client.email}`} className="inline-flex min-h-11 min-w-0 items-center gap-2 font-semibold text-wine"><Mail size={17} className="shrink-0" /><span className="truncate">{b.client.email}</span></a>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {b.status === 'pending' && <Button onClick={() => update('confirmed', 'Booking confirmed')}>Confirm</Button>}
            {b.status === 'confirmed' && started && <><Button onClick={() => update('completed', 'Marked as completed')}>Mark completed</Button><Button variant="secondary" onClick={() => update('no_show', 'Marked as a no-show')}>No-show</Button></>}
            {holdsSlot(b) && <><Button variant="secondary" onClick={() => setMoving(true)}>Move</Button><Button variant="danger" onClick={() => update('cancelled', b.status === 'pending' ? 'Request declined' : 'Booking cancelled')}>{b.status === 'pending' ? 'Decline' : 'Cancel booking'}</Button></>}
          </div>
        </>
      )}
    </Dialog>
  );
}

export function Today() {
  const { bookings, settings, availability, styles } = useStudio();
  const now = useNow();
  const [open, setOpen] = useState<string | null>(null);
  const today = bookings.filter((b) => b.date === now.date && b.status !== 'cancelled').sort(byTime);
  const requests = bookings.filter((b) => b.status === 'pending').sort(byTime);
  const next = bookings.filter((b) => b.date > now.date && b.status === 'confirmed').sort(byTime).slice(0, 5);
  const week = startOfWeek(now.date), weekEnd = addDays(week, 6);
  const booked = bookings.filter((b) => b.date >= week && b.date <= weekEnd && ['confirmed', 'completed'].includes(b.status));
  const hours = windowsFor(now.date, availability);
  return (
    <>
      <PageTitle title={longDay(now.date)} />
      <p className="-mt-4 mb-8 text-soft">{hours.length ? `Open ${hours.map((w) => `${time(w.start)} to ${time(w.end)}`).join(' and ')}.` : 'The studio is closed today.'} This week: {booked.length} {booked.length === 1 ? 'appointment' : 'appointments'} worth {money(booked.reduce((n, b) => n + b.price, 0), settings.currency)}.</p>
      {!styles.some((s) => s.live) && <p className="mb-8 rounded-2xl bg-honey-pale p-4">No styles are live, so nobody can book yet. <Link href="/studio/styles" className="font-semibold underline">Add a style</Link></p>}
      <div className="grid gap-10 lg:grid-cols-2">
        <section className="min-w-0">
          <h2 className="mb-3 text-2xl">In the chair today</h2>
          {today.length ? today.map((b) => <Row key={b.id} b={b} onOpen={setOpen} showDate={false} />) : <p className="rounded-2xl bg-mist p-5 text-soft">No appointments today.</p>}
          <h2 className="mb-3 mt-10 text-2xl">Coming up</h2>
          {next.length ? next.map((b) => <Row key={b.id} b={b} onOpen={setOpen} />) : <p className="rounded-2xl bg-mist p-5 text-soft">Nothing confirmed yet. <Link href="/studio/share" className="font-semibold text-wine underline">Share your booking link</Link></p>}
        </section>
        <section className="min-w-0">
          <h2 className="mb-3 text-2xl">Requests to answer</h2>
          {requests.length ? requests.map((b) => <Row key={b.id} b={b} onOpen={setOpen} />) : <p className="rounded-2xl bg-mist p-5 text-soft">You&apos;re all caught up.</p>}
        </section>
      </div>
      <BookingDialog key={open} id={open} onClose={() => setOpen(null)} />
    </>
  );
}

const TABS = [['upcoming', 'Upcoming'], ['pending', 'Requests'], ['past', 'Past'], ['cancelled', 'Cancelled']] as const;

export function Bookings() {
  const { bookings } = useStudio();
  const now = useNow();
  const [view, setView] = useState<'week' | 'list'>('week');
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('upcoming');
  const [q, setQ] = useState('');
  const [blocking, setBlocking] = useState<BlockStart | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const inTab = (b: Booking) => tab === 'cancelled' ? b.status === 'cancelled' : tab === 'pending' ? b.status === 'pending'
    : tab === 'upcoming' ? b.date >= now.date && holdsSlot(b) : b.status !== 'cancelled' && (b.date < now.date || !holdsSlot(b));
  const list = bookings.filter(inTab).filter((b) => `${b.client.name} ${b.client.phone} ${b.client.email} ${b.styleName} ${b.ref}`.toLowerCase().includes(q.trim().toLowerCase())).sort(byTime);
  if (tab === 'past' || tab === 'cancelled') list.reverse();
  const seg = 'min-h-11 rounded-full px-5 font-semibold aria-pressed:bg-ink aria-pressed:text-white';
  return (
    <>
      <PageTitle title="Bookings"><div className="flex flex-wrap items-center gap-3"><Button variant="secondary" onClick={() => setBlocking({ date: now.date })}><Ban size={17} />Block time</Button><div className="rounded-full bg-mist" role="group" aria-label="View"><button type="button" className={seg} aria-pressed={view === 'week'} onClick={() => setView('week')}>Week</button><button type="button" className={seg} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button></div></div></PageTitle>
      {view === 'week' ? <Week onOpen={setOpen} onBlock={setBlocking} onBlocked={setBlocked} /> : (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="no-bar flex max-w-full overflow-x-auto" role="group" aria-label="Filter">{TABS.map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={cx(seg, 'shrink-0')}>{l}</button>)}</div>
            <div className="w-full sm:w-72"><TextField label="Search" type="search" placeholder="Client, style or reference" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          {list.length ? list.map((b) => <Row key={b.id} b={b} onOpen={setOpen} />) : <Empty title={q ? 'No matches' : 'Nothing here'} />}
        </>
      )}
      <BookingDialog key={open} id={open} onClose={() => setOpen(null)} />
      {blocking && <BlockDialog at={blocking} onClose={() => setBlocking(null)} />}
      {blocked && <UnblockDialog blocked={blocked} onClose={() => setBlocked(null)} />}
    </>
  );
}

const HATCH = 'repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--color-ink) 9%, transparent) 6px 8px)';

function Week({ onOpen, onBlock, onBlocked }: { onOpen: (id: string) => void; onBlock: (at: BlockStart) => void; onBlocked: (b: Blocked) => void }) {
  const { bookings, availability } = useStudio();
  const now = useNow();
  const [offset, setOffset] = useState(0);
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
  return (
    <>
      <div className="mb-4 flex items-center gap-1">
        <IconButton label="Previous week" onClick={() => setOffset(offset - 1)}><ChevronLeft /></IconButton><IconButton label="Next week" onClick={() => setOffset(offset + 1)}><ChevronRight /></IconButton>
        <h2 className="ml-2 text-xl" aria-live="polite">{day(first, { month: 'short', day: 'numeric' })} – {day(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}</h2>
        {offset !== 0 && <Button size="sm" variant="ghost" onClick={() => setOffset(0)}>This week</Button>}
      </div>
      <div className="md:hidden">
        {days.map((d) => { const list = shown.filter((b) => b.date === d); return (
          <section key={d} className="border-t py-3"><div className="flex min-h-9 items-center justify-between gap-3"><h3 className={cx('text-base', d === now.date && 'text-wine')}>{longDay(d)}</h3>{d >= now.date && !isDayOff(d, availability) && <Button size="sm" variant="ghost" aria-label={`Block ${longDay(d)}`} onClick={() => onBlock({ date: d })}>Block</Button>}</div>{blocksOn(d, availability).map((b) => <button key={b.hours?.start ?? 'day'} type="button" onClick={() => onBlocked(b)} className="my-1.5 flex min-h-11 w-full items-center gap-2.5 rounded-xl bg-mist px-3 py-2 text-left text-sm" style={{ backgroundImage: HATCH }}><Ban size={16} className="shrink-0" /><span className="font-semibold">{b.hours ? `${time(b.hours.start)} – ${time(b.hours.end)}` : 'All day'}</span><span className="min-w-0 truncate">{noteOf(d)}</span></button>)}{list.length ? list.map((b) => <Row key={b.id} b={b} onOpen={onOpen} showDate={false} />) : !isDayOff(d, availability) && <p className="py-1 text-sm text-soft">{windowsFor(d, availability).length ? 'Open, nothing booked' : 'Closed'}</p>}</section>
        ); })}
      </div>
      <div className="hidden overflow-hidden rounded-2xl border md:block">
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] border-b">
          <span />{days.map((d) => <button key={d} type="button" disabled={d < now.date || isDayOff(d, availability)} title={d < now.date || isDayOff(d, availability) ? undefined : 'Block this day'} aria-label={`Block ${longDay(d)}`} onClick={() => onBlock({ date: d })} className={cx('group flex items-center justify-between border-l px-2 py-2.5 text-left text-sm', d === now.date ? 'bg-wine text-white' : 'enabled:hover:bg-mist')}><span><span className="font-semibold">{day(d, { weekday: 'short' })}</span> {Number(d.slice(8))}</span><Ban size={15} aria-hidden className="opacity-0 group-enabled:group-hover:opacity-100 group-focus-visible:opacity-100" /></button>)}
        </div>
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)]" style={{ height: px(to * 60) }}>
          <div className="relative">{Array.from({ length: to - from - 1 }, (_, i) => <span key={i} className="absolute right-2 -translate-y-1/2 text-xs text-soft" style={{ top: (i + 1) * 48 }}>{time((from + i + 1) * 60)}</span>)}</div>
          {days.map((d) => (
            <div key={d} className="relative border-l bg-mist">
              {windowsFor(d, availability).map((w) => <div key={w.start} title={d >= now.date ? 'Press to block' : undefined} className={cx('absolute inset-x-0 bg-paper', d >= now.date && 'cursor-pointer')} onClick={d >= now.date ? (e) => onBlock({ date: d, start: w.start + Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / 24) * 30 }) : undefined} style={{ top: px(w.start), height: px(w.end) - px(w.start), backgroundImage: 'linear-gradient(var(--color-line) 1px, transparent 1px)', backgroundSize: '100% 48px' }} />)}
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
    </>
  );
}
