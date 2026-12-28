'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, dayState, nextOpenings, weekday } from '@/lib/engine';
import { day, duration, longDay, time } from '@/lib/format';
import { useNow, useStore } from '@/lib/store';
import { IconButton, cx } from './ui';

export type Slot = { date: string; start: number };

const monthOf = (d: string) => `${d.slice(0, 7)}-01`;
const shiftMonth = (first: string, n: 1 | -1) => monthOf(addDays(first, n > 0 ? 31 : -1));

const WHY = {
  closed: 'The studio is closed that day.',
  full: 'That day is fully booked for an appointment this long.',
  too_long: 'That day is too short for this appointment.',
  outside: 'That day is outside the booking window.',
  open: '',
};

/** Month calendar plus start times. Render only once the store is ready. */
export function TimePicker({ minutes, value, onPick, ignoreId }: { minutes: number; value: Slot | null; onPick: (s: Slot | null) => void; ignoreId?: string }) {
  const { availability, bookings } = useStore();
  const now = useNow();
  const q = { minutes, availability, bookings, now, ignoreId };
  const [first] = nextOpenings(q, 1);
  const [picked, setPicked] = useState<string | null>(value?.date ?? null);
  const date = picked ?? first?.date ?? now.date;
  const [shown, setShown] = useState<string | null>(null);
  const month = shown ?? monthOf(date);
  const next = shiftMonth(month, 1);
  const lead = (weekday(month) + 6) % 7;
  const cells = Array.from({ length: lead + (Date.parse(next) - Date.parse(month)) / 86_400_000 }, (_, i) => (i < lead ? null : addDays(month, i - lead)));
  const state = dayState({ ...q, date });
  const groups = [['Morning', 0, 720], ['Afternoon', 720, 1020], ['Evening', 1020, 1440]] as const;

  if (!first) return <p className="rounded-2xl bg-mist p-5">Nothing is open for a {duration(minutes)} appointment right now. Try a shorter length or fewer extras.</p>;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xl" aria-live="polite">{day(month, { month: 'long', year: 'numeric' })}</h3>
          <div className="flex">
            <IconButton label="Previous month" disabled={month <= monthOf(now.date)} onClick={() => setShown(shiftMonth(month, -1))}><ChevronLeft /></IconButton>
            <IconButton label="Next month" disabled={next > addDays(now.date, availability.maxDaysAhead)} onClick={() => setShown(next)}><ChevronRight /></IconButton>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} aria-hidden className="pb-1 text-sm font-semibold text-soft">{d}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const open = dayState({ ...q, date: d }).slots.length > 0;
            return (
              <button key={d} type="button" disabled={!open} aria-pressed={d === date} aria-label={`${longDay(d)}${open ? '' : ', unavailable'}`}
                onClick={() => { setPicked(d); setShown(null); if (value?.date !== d) onPick(null); }}
                className={cx('aspect-square max-h-14 w-full rounded-xl font-semibold tabular-nums transition-colors', d === date && open ? 'bg-wine text-white' : open ? 'bg-blush hover:bg-wine hover:text-white' : 'font-normal text-soft/60')}>
                {Number(d.slice(8))}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <h3 className="mb-3 text-xl">{longDay(date)}</h3>
        {!state.slots.length && <p className="text-soft">{WHY[state.reason]}</p>}
        <div className="space-y-5">
          {groups.map(([label, from, to]) => {
            const slots = state.slots.filter((t) => t >= from && t < to);
            return slots.length > 0 && (
              <div key={label}>
                <p className="mb-2 text-sm text-soft">{label}</p>
                <div className="grid grid-cols-3 gap-2">
                  {slots.map((t) => <button key={t} type="button" aria-pressed={value?.date === date && value.start === t} onClick={() => onPick({ date, start: t })}
                    className="min-h-11 rounded-xl border border-ink/20 px-1 text-[15px] font-semibold tabular-nums transition-colors hover:border-ink aria-pressed:border-wine aria-pressed:bg-wine aria-pressed:text-white">{time(t)}</button>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
