'use client';
import { CalendarPlus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { download, icsFor } from '@/lib/browser';
import { canChange, holdsSlot } from '@/lib/engine';
import { money, time } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useNow, useReady, useStore } from '@/lib/store';
import { WhatsAppLink } from './site-shell';
import { TimePicker, type Slot } from './time-picker';
import { Button, ButtonLink, Dialog, Empty, Loading, StatusTag, TextField } from './ui';

export function FindBooking() {
  const { t, href } = useI18n();
  const [ref, setRef] = useState('');
  const router = useRouter();
  const clean = ref.replace(/[^a-z0-9]/gi, '').toUpperCase();
  return (
    <div className="wrap max-w-lg pt-10 md:pt-16">
      <h1 className="text-4xl">{t.booking.find}</h1>
      <p className="mt-3 text-soft">{t.booking.findText}</p>
      <form className="mt-7 space-y-4" onSubmit={(e) => { e.preventDefault(); if (clean) router.push(href(`/booking/${clean}`)); }}>
        <TextField label={t.booking.ref} value={ref} onChange={(e) => setRef(e.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={12} className="font-semibold uppercase tracking-widest" />
        <Button type="submit" disabled={!clean} className="w-full">{t.booking.findCta}</Button>
      </form>
    </div>
  );
}

export function BookingView({ refCode }: { refCode: string }) {
  const { t, lang, href, duration, longDay } = useI18n();
  const { bookings, settings, setStatus, reschedule } = useStore();
  const ready = useReady();
  const now = useNow();
  const isNew = useSearchParams().has('new');
  const [dialog, setDialog] = useState<'move' | 'cancel' | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  if (!ready) return <Loading />;
  const b = bookings.find((x) => x.ref === refCode.toUpperCase());
  if (!b) return <div className="wrap pt-12"><Empty title={t.booking.missing}><p>{t.booking.missingText}</p><ButtonLink href={href('/booking')} className="mt-5">{t.booking.again}</ButtonLink></Empty></div>;

  const names = (lang === 'hu' && b.hu) || b;
  const editable = canChange(b, now, settings.cancelNoticeHours);
  const title = b.status === 'cancelled' ? t.booking.cancelled : b.status === 'pending' ? (isNew ? t.booking.sent : t.booking.waiting) : b.status === 'confirmed' ? t.booking.booked : t.booking.yours;
  const text = b.status === 'pending' ? t.booking.pendingText : b.status === 'confirmed' ? t.booking.confirmedText : '';

  return (
    <div className="wrap max-w-2xl pt-10 md:pt-16">
      <h1 className="text-4xl md:text-5xl">{title}</h1>
      {text && <p className="mt-3 text-lg text-soft">{text}</p>}
      <div className="mt-8 rounded-3xl bg-blush p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="font-display text-2xl font-semibold leading-tight">{longDay(b.date)}<br />{time(b.start)}</p><StatusTag status={b.status} />
        </div>
        <dl className="mt-6 space-y-2.5 border-t border-ink/10 pt-5 [&>div]:flex [&>div]:justify-between [&>div]:gap-6 [&_dd]:text-right [&_dd]:font-medium">
          <div><dt>{t.booking.style}</dt><dd>{names.styleName}</dd></div>
          <div><dt>{t.booking.options}</dt><dd>{[names.sizeName, names.lengthName, t.hair[b.color], ...names.addOnNames].filter(Boolean).join(', ')}</dd></div>
          <div><dt>{t.book.time}</dt><dd>{duration(b.minutes)}</dd></div>
          <div><dt>{t.book.total}</dt><dd>{money(b.price, settings.currency)}</dd></div>
          {b.deposit > 0 && <div><dt>{t.book.deposit}</dt><dd>{money(b.deposit, settings.currency)}</dd></div>}
          {b.status === 'confirmed' && settings.address && <div><dt>{t.booking.address}</dt><dd>{settings.address}</dd></div>}
          <div><dt>{t.booking.reference}</dt><dd className="font-bold tracking-widest">{b.ref}</dd></div>
        </dl>
      </div>
      <p className="mt-4 text-soft">{t.booking.keep}{b.deposit > 0 && holdsSlot(b) && ` ${own(settings, 'depositNote', lang)}`}</p>
      {holdsSlot(b) && (
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => download(`${b.ref}.ics`, icsFor(b, settings, t.booking.event(names.styleName, settings.name)), 'text/calendar')}><CalendarPlus size={18} />{t.booking.calendar}</Button>
          {editable && <><Button variant="secondary" onClick={() => { setSlot(null); setDialog('move'); }}>{t.booking.move}</Button><Button variant="danger" onClick={() => setDialog('cancel')}>{t.booking.cancel}</Button></>}
        </div>
      )}
      {holdsSlot(b) && !editable && <p className="mt-4">{t.booking.late(settings.cancelNoticeHours)}</p>}
      <WhatsAppLink className="mt-4" message={t.booking.messageText(b.ref)}>{t.booking.message}</WhatsAppLink>
      {b.status === 'cancelled' && <ButtonLink href={href('/styles')} className="mt-6">{t.booking.rebook}</ButtonLink>}

      <Dialog wide open={dialog === 'move'} onClose={() => setDialog(null)} title={t.booking.moveTitle}>
        <TimePicker minutes={b.minutes} ignoreId={b.id} value={slot} onPick={setSlot} />
        <Button className="mt-6 w-full" disabled={!slot} onClick={() => {
          if (slot && reschedule(b.id, slot.date, slot.start)) { toast.success(t.booking.moved); setDialog(null); } else { setSlot(null); toast.error(t.book.taken); }
        }}>{slot ? t.booking.moveTo(longDay(slot.date), time(slot.start)) : t.detail.choose}</Button>
      </Dialog>
      <Dialog open={dialog === 'cancel'} onClose={() => setDialog(null)} title={t.booking.cancelTitle}>
        <p className="text-soft">{t.booking.cancelText(names.styleName, longDay(b.date), time(b.start))}</p>
        <div className="mt-6 flex flex-wrap gap-2"><Button variant="danger" onClick={() => { setStatus(b.id, 'cancelled'); setDialog(null); toast.success(t.booking.cancelledToast); }}>{t.booking.cancel}</Button><Button variant="ghost" onClick={() => setDialog(null)}>{t.booking.keepIt}</Button></div>
      </Dialog>
    </div>
  );
}
