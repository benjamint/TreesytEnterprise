'use client';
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
        <p className="-mt-2 text-soft">Clients can&apos;t book the time you block. Use it for days off, or for a booking you took by phone.</p>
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
        <TextField label="Private note" placeholder="Holiday, or the client's name" hint="Clients never see this." maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
        {clash.length > 0 && <p className="rounded-2xl bg-honey-pale p-4">You already have {clash.length === 1 ? `a booking then: ${clash[0].client.name}, ${day(clash[0].date)} at ${time(clash[0].start)}` : `${clash.length} bookings then`}. Blocking won&apos;t cancel {clash.length === 1 ? 'it' : 'them'}.</p>}
        <Button className="w-full" disabled={!!problem || !!badHours} onClick={submit}>Block</Button>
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
