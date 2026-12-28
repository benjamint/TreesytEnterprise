'use client';
import { Ban, CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { addDays, block, blockedOn, holdsSlot, isDayOff, unblock } from '@/lib/engine';
import { day, longDay, time } from '@/lib/format';
import { useNow } from '@/lib/store';
import { attempt, useStudio } from '@/lib/studio-store';
import type { Availability, Window } from '@/lib/types';
import { done } from './studio-kit';
import { Button, Dialog, Select, TextField, Toggle } from './ui';

/** What the dialog starts with: a date, and an hour when a time in the calendar was pressed. */
export type BlockStart = { date: string; start?: number };
export type Blocked = { date: string; hours: Window | null };

const HALF_HOURS = Array.from({ length: 49 }, (_, i) => i * 30);
const clock = (t: number) => (t === 1440 ? 'Midnight' : time(t));

/** Saves, and offers to put the old hours back. */
function useSaveHours() {
  const { availability, saveAvailability } = useStudio();
  return async (next: Availability, message: string, description: string) => {
    if (!await attempt(() => saveAvailability(next))) return false;
    done(message, { description, undo: async () => { if (await attempt(() => saveAvailability(availability))) toast.success('Undone'); } });
    return true;
  };
}

export function BlockDialog({ at, onClose }: { at: BlockStart; onClose: () => void }) {
  const { availability, bookings } = useStudio();
  const now = useNow();
  const save = useSaveHours();
  const [from, setFrom] = useState(at.date);
  const [to, setTo] = useState(at.date);
  const [allDay, setAllDay] = useState(at.start === undefined);
  const [start, setStart] = useState(at.start ?? 720);
  const [end, setEnd] = useState(Math.min(1440, (at.start ?? 720) + 60));
  const [note, setNote] = useState('');

  const last = addDays(now.date, 365);
  const problem = !from || !to ? 'Choose the dates.' : from < now.date ? 'Choose today or later.' : to < from ? 'The last day is before the first.' : to > last ? 'Choose a date within the next year.' : '';
  const badHours = !allDay && end <= start ? 'This is before the start.' : '';
  const clash = problem || badHours ? [] : bookings.filter((b) => holdsSlot(b) && b.date >= from && b.date <= to && (allDay || (b.start < end && b.start + b.minutes > start)));
  const many = from !== to;

  const submit = async () => {
    const next = block(availability, { from, to, hours: allDay ? null : { start, end }, note: note.trim() });
    if (JSON.stringify(next) === JSON.stringify(availability)) { toast.error(allDay ? 'That is already blocked.' : 'You are already closed then.'); return; }
    if (await save(next, many ? `Blocked ${day(from)} to ${day(to)}` : allDay ? `${day(from)} is blocked` : `Blocked ${clock(start)} to ${clock(end)}, ${day(from)}`, clash.length ? 'Nobody new can book then. Bookings you already have are kept.' : 'Nobody can book then.')) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Block time">
      <div className="space-y-5">
        <p className="-mt-2 text-soft">Clients can&apos;t book the time you block. Bookings you already have are kept.</p>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="First day" type="date" min={now.date} max={last} value={from} onChange={(e) => { setFrom(e.target.value); if (!many || e.target.value > to) setTo(e.target.value); }} />
          <TextField label="Last day" type="date" min={from || now.date} max={last} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {problem && <p className="text-sm font-medium text-alert">{problem}</p>}
        <Toggle label="All day" checked={allDay} onChange={setAllDay} />
        {!allDay && (
          <div>
            <div className="grid grid-cols-2 gap-3">
              <Select label="From" value={start} onChange={(e) => { const s = Number(e.target.value); setStart(s); if (end <= s) setEnd(Math.min(1440, s + 60)); }}>{HALF_HOURS.slice(0, -1).map((t) => <option key={t} value={t}>{clock(t)}</option>)}</Select>
              <Select label="To" value={end} error={badHours || undefined} onChange={(e) => setEnd(Number(e.target.value))}>{HALF_HOURS.slice(1).map((t) => <option key={t} value={t}>{clock(t)}</option>)}</Select>
            </div>
            {many && <p className="mt-1.5 text-sm text-soft">The same hours on each of these days.</p>}
          </div>
        )}
        <TextField label="Private note" placeholder="Holiday, school run" hint="Clients never see this." maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
        {clash.length > 0 && <p className="rounded-2xl bg-honey-pale p-4">You already have {clash.length === 1 ? `a booking then: ${clash[0].client.name}, ${day(clash[0].date)} at ${time(clash[0].start)}` : `${clash.length} bookings then`}. Blocking won&apos;t cancel {clash.length === 1 ? 'it' : 'them'}.</p>}
        <Button className="w-full" disabled={!!problem || !!badHours} onClick={submit}>Block</Button>
      </div>
    </Dialog>
  );
}

/** After pressing an empty time or a day: which of the two did she mean? */
export function AddDialog({ at, onBlock, onClose }: { at: BlockStart; onBlock: () => void; onClose: () => void }) {
  const CHOICE = 'flex min-h-16 w-full items-center gap-4 rounded-2xl border border-ink/20 px-4 py-3 text-left hover:border-wine';
  return (
    <Dialog open onClose={onClose} title={at.start === undefined ? longDay(at.date) : `${longDay(at.date)}, ${time(at.start)}`}>
      <div className="space-y-3">
        <Link href={`/studio/bookings/new?date=${at.date}${at.start === undefined ? '' : `&time=${at.start}`}`} className={CHOICE}><CalendarPlus size={22} className="shrink-0 text-wine" /><span><span className="block font-semibold">Add a booking</span><span className="block text-sm text-soft">For a client who called or wrote to you</span></span></Link>
        <button type="button" onClick={onBlock} className={CHOICE}><Ban size={22} className="shrink-0 text-wine" /><span><span className="block font-semibold">Block time</span><span className="block text-sm text-soft">So nobody can book it</span></span></button>
      </div>
    </Dialog>
  );
}

export function UnblockDialog({ blocked: { date, hours }, onClose }: { blocked: Blocked; onClose: () => void }) {
  const { availability } = useStudio();
  const save = useSaveHours();
  const note = availability.overrides.find((o) => o.date === date)?.note;
  return (
    <Dialog open onClose={onClose} title={hours ? 'Blocked time' : 'Blocked day'}>
      <p className="font-semibold">{longDay(date)}{hours && `, ${clock(hours.start)} – ${clock(hours.end)}`}</p>
      {note && <p className="mt-1 text-soft">{note}</p>}
      <p className="mt-3 text-soft">Nobody can book this. {hours ? 'Opening it again lets clients book these hours.' : 'Opening it again brings back your weekly hours.'}</p>
      <div className="mt-6 flex gap-2"><Button onClick={async () => { if (await save(unblock(availability, date, hours), 'Open for booking again', `Clients can book ${day(date)} during your open hours.`)) onClose(); }}>Open again</Button><Button variant="ghost" onClick={onClose}>Keep blocked</Button></div>
    </Dialog>
  );
}

/** What is blocked on a date: one entry for a whole day, or one for each stretch of hours. */
export const blocksOn = (date: string, a: Availability): Blocked[] =>
  isDayOff(date, a) ? [{ date, hours: null }] : blockedOn(date, a).map((hours) => ({ date, hours }));
