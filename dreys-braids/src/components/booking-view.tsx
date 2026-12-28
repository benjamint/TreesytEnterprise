'use client';
import { CalendarPlus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { download, icsFor } from '@/lib/browser';
import { canChange, holdsSlot } from '@/lib/engine';
import { HAIR, duration, longDay, money, time } from '@/lib/format';
import { useNow, useReady, useStore } from '@/lib/store';
import { WhatsAppLink } from './site-shell';
import { TimePicker, type Slot } from './time-picker';
import { Button, ButtonLink, Dialog, Empty, Loading, StatusTag, TextField } from './ui';

export function FindBooking() {
  const [ref, setRef] = useState('');
  const router = useRouter();
  const clean = ref.replace(/[^a-z0-9]/gi, '').toUpperCase();
  return (
    <div className="wrap max-w-lg pt-10 md:pt-16">
      <h1 className="text-4xl">Find my booking</h1>
      <p className="mt-3 text-soft">Enter the reference from your confirmation to see, move or cancel your appointment.</p>
      <form className="mt-7 space-y-4" onSubmit={(e) => { e.preventDefault(); if (clean) router.push(`/booking/${clean}`); }}>
        <TextField label="Booking reference" value={ref} onChange={(e) => setRef(e.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={12} className="font-semibold uppercase tracking-widest" />
        <Button type="submit" disabled={!clean} className="w-full">Find booking</Button>
      </form>
    </div>
  );
}

export function BookingView({ refCode }: { refCode: string }) {
  const { bookings, settings, setStatus, reschedule } = useStore();
  const ready = useReady();
  const now = useNow();
  const isNew = useSearchParams().has('new');
  const [dialog, setDialog] = useState<'move' | 'cancel' | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  if (!ready) return <Loading />;
  const b = bookings.find((x) => x.ref === refCode.toUpperCase());
  if (!b) return <div className="wrap pt-12"><Empty title="We can't find that booking"><p>Check the reference and try again.</p><ButtonLink href="/booking" className="mt-5">Try another reference</ButtonLink></Empty></div>;

  const editable = canChange(b, now, settings.cancelNoticeHours);
  const title = b.status === 'cancelled' ? 'This booking is cancelled' : b.status === 'pending' ? (isNew ? 'Request sent' : 'Waiting for Drey to confirm') : b.status === 'confirmed' ? "You're booked" : 'Your appointment';
  const text = b.status === 'pending' ? 'Your time is held while Drey looks at your request.' : b.status === 'confirmed' ? 'Your chair is reserved. See you soon.' : '';

  return (
    <div className="wrap max-w-2xl pt-10 md:pt-16">
      <h1 className="text-4xl md:text-5xl">{title}</h1>
      {text && <p className="mt-3 text-lg text-soft">{text}</p>}
      <div className="mt-8 rounded-3xl bg-blush p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="font-display text-2xl font-semibold leading-tight">{longDay(b.date)}<br />{time(b.start)}</p><StatusTag status={b.status} />
        </div>
        <dl className="mt-6 space-y-2.5 border-t border-ink/10 pt-5 [&>div]:flex [&>div]:justify-between [&>div]:gap-6 [&_dd]:text-right [&_dd]:font-medium">
          <div><dt>Style</dt><dd>{b.styleName}</dd></div>
          <div><dt>Options</dt><dd>{[b.sizeName, b.lengthName, HAIR[b.color].name, ...b.addOnNames].filter(Boolean).join(', ')}</dd></div>
          <div><dt>Time in the chair</dt><dd>{duration(b.minutes)}</dd></div>
          <div><dt>Total</dt><dd>{money(b.price, settings.currency)}</dd></div>
          {b.deposit > 0 && <div><dt>Deposit</dt><dd>{money(b.deposit, settings.currency)}</dd></div>}
          {b.status === 'confirmed' && settings.address && <div><dt>Address</dt><dd>{settings.address}</dd></div>}
          <div><dt>Reference</dt><dd className="font-bold tracking-widest">{b.ref}</dd></div>
        </dl>
      </div>
      <p className="mt-4 text-soft">Keep your reference. You need it to open this page again.{b.deposit > 0 && holdsSlot(b) && ` ${settings.depositNote}`}</p>
      {holdsSlot(b) && (
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => download(`${b.ref}.ics`, icsFor(b, settings), 'text/calendar')}><CalendarPlus size={18} />Add to calendar</Button>
          {editable && <><Button variant="secondary" onClick={() => { setSlot(null); setDialog('move'); }}>Move</Button><Button variant="danger" onClick={() => setDialog('cancel')}>Cancel booking</Button></>}
        </div>
      )}
      {holdsSlot(b) && !editable && <p className="mt-4">It is less than {settings.cancelNoticeHours} hours away, so please contact the studio directly to make a change.</p>}
      <WhatsAppLink className="mt-4" message={`Hi! This is about my booking ${b.ref}.`}>Message about this booking</WhatsAppLink>
      {b.status === 'cancelled' && <ButtonLink href="/styles" className="mt-6">Book something else</ButtonLink>}

      <Dialog wide open={dialog === 'move'} onClose={() => setDialog(null)} title="Move your appointment">
        <TimePicker minutes={b.minutes} ignoreId={b.id} value={slot} onPick={setSlot} />
        <Button className="mt-6 w-full" disabled={!slot} onClick={() => {
          if (slot && reschedule(b.id, slot.date, slot.start)) { toast.success('Appointment moved'); setDialog(null); } else { setSlot(null); toast.error('That time was just taken. Please choose another.'); }
        }}>{slot ? `Move to ${longDay(slot.date)}, ${time(slot.start)}` : 'Choose a time'}</Button>
      </Dialog>
      <Dialog open={dialog === 'cancel'} onClose={() => setDialog(null)} title="Cancel this booking?">
        <p className="text-soft">{b.styleName}, {longDay(b.date)} at {time(b.start)}. Your time will be offered to someone else.</p>
        <div className="mt-6 flex flex-wrap gap-2"><Button variant="danger" onClick={() => { setStatus(b.id, 'cancelled'); setDialog(null); toast.success('Booking cancelled'); }}>Cancel booking</Button><Button variant="ghost" onClick={() => setDialog(null)}>Keep it</Button></div>
      </Dialog>
    </div>
  );
}
