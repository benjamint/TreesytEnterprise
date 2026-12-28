'use client';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { readPhoto } from '@/lib/browser';
import { dayState, depositFor, fromPrice } from '@/lib/engine';
import { HAIR, duration, longDay, money, time } from '@/lib/format';
import { useNow, useReady, useStore } from '@/lib/store';
import type { Style } from '@/lib/types';
import { StyleImage } from './braid-art';
import { StyleOptions, fromQuery, useQuote } from './style-options';
import { TimePicker, type Slot } from './time-picker';
import { Button, Empty, Loading, TextArea, TextField, cx } from './ui';

export function BookingFlow() {
  const ready = useReady();
  const { styles, categories, settings } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const live = styles.filter((s) => s.live);
  const slug = params.get('style');
  const style = live.find((s) => s.slug === slug);
  if (!ready) return <Loading />;
  if (style) return <Steps key={style.id} style={style} />;
  return (
    <div className="wrap max-w-4xl pt-8 md:pt-12">
      <h1 className="text-4xl md:text-5xl">Which style would you like?</h1>
      {slug && <p className="mt-3 text-soft">That style isn&apos;t available any more. Here is what is on the menu.</p>}
      {!live.length && <div className="mt-8"><Empty title="No styles yet"><p>Please check back soon.</p></Empty></div>}
      {categories.map((c) => {
        const list = live.filter((s) => s.categoryId === c.id);
        return list.length > 0 && (
          <section key={c.id} className="mt-9">
            <h2 className="mb-3 text-2xl">{c.name}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map((s) => (
                <button key={s.id} type="button" onClick={() => router.push(`/book?style=${s.slug}`)} className="flex items-center gap-4 rounded-2xl border border-ink/15 p-2 text-left transition-colors hover:border-wine">
                  <span className="size-18 shrink-0 overflow-hidden rounded-xl"><StyleImage style={s} className="size-full" /></span>
                  <span className="flex-1 font-semibold">{s.name}</span>
                  <span className="pr-3 text-soft tabular-nums">from {money(fromPrice(s), settings.currency)}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const STEPS = ['Style', 'Time', 'Your details'];
const EMPTY = { name: '', phone: '', email: '', notes: '' };

function Steps({ style }: { style: Style }) {
  const { settings, availability, bookings, addBooking } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const now = useNow();
  const [sel, setSel] = useState(() => fromQuery(style, params));
  const q = useQuote(style, sel);
  const isFree = (s: Slot | null, minutes = q.minutes) => !!s && dayState({ date: s.date, minutes, availability, bookings, now }).slots.includes(s.start);
  const [slot, setSlot] = useState<Slot | null>(() => {
    const date = params.get('date') ?? '', start = Number(params.get('time') ?? NaN);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(start) ? { date, start } : null;
  });
  // A longer style or a new booking can rule out a time chosen earlier.
  const chosen = isFree(slot) ? slot : null;
  const [step, setStep] = useState(() => (params.has('size') ? (chosen ? 2 : 1) : 0));
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const deposit = depositFor(q.price, settings);
  const color = `${HAIR[sel.color].name} (${sel.color})`;

  useEffect(() => { if (moved.current) { window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); } moved.current = true; }, [step]);

  const digits = form.phone.replace(/\D/g, '');
  const errors = {
    name: form.name.trim() ? '' : 'Enter your name.',
    phone: digits.length >= 7 && digits.length <= 15 ? '' : 'Enter a phone number we can reach you on.',
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? '' : 'Enter an email address, like name@example.com.',
    agreed: agreed ? '' : 'Please read and accept the policies to continue.',
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : '') || undefined;
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!chosen) { setStep(1); return; }
    if (Object.values(errors).some(Boolean)) {
      setTried(true);
      setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSending(true);
    const b = addBooking({
      styleId: style.id, styleName: style.name, sizeName: q.size?.name ?? '', lengthName: q.length?.name ?? '', addOnNames: q.extras.map((x) => x.name), color: sel.color,
      price: q.price, deposit, minutes: q.minutes, date: chosen.date, start: chosen.start,
      client: { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() }, notes: form.notes.trim(), photo,
    });
    if (b) { router.push(`/booking/${b.ref}?new=1`); return; }
    setSending(false); setSlot(null); setStep(1);
    toast.error('That time was just taken. Please choose another.');
  };

  const next = step === 0 ? { label: 'Choose a time', go: () => setStep(1), off: false }
    : step === 1 ? { label: 'Continue', go: () => setStep(2), off: !chosen }
      : { label: settings.autoConfirm ? 'Book appointment' : 'Request appointment', go: submit, off: sending };

  return (
    <div className="wrap pt-5 md:pt-10">
      <ol className="mb-7 flex gap-2" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1 sm:flex-none">
            <button type="button" disabled={i > step} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}
              className={cx('w-full border-t-4 pt-2 text-left text-sm font-semibold sm:w-40', i <= step ? 'border-wine text-ink' : 'border-line text-soft')}>{s}</button>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_21rem] lg:gap-14">
        <div className="min-w-0">
          <h1 ref={top} tabIndex={-1} className="mb-6 text-3xl outline-none md:text-4xl">{[style.name, 'When suits you?', 'Your details'][step]}</h1>

          {step === 0 && <><StyleOptions style={style} sel={sel} onChange={setSel} /><Button variant="ghost" className="mt-6 -ml-4" onClick={() => router.push('/book')}>Choose a different style</Button></>}

          {step === 1 && <TimePicker minutes={q.minutes} value={chosen} onPick={setSlot} />}

          {step === 2 && (
            <form ref={formRef} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="max-w-xl space-y-5">
              {!chosen && <p role="alert" className="rounded-2xl bg-honey-pale p-4">Your time is no longer free. <button type="button" className="font-semibold underline" onClick={() => setStep(1)}>Choose another time</button></p>}
              <TextField label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={err('name')} />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Phone" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={err('phone')} />
                <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={err('email')} />
              </div>
              <TextArea label="Anything Drey should know? (optional)" hint="Scalp sensitivity, allergies, or details about the look you want." maxLength={600} value={form.notes} onChange={set('notes')} />
              <div>
                <p className="mb-1.5 text-sm font-semibold">Inspiration photo (optional)</p>
                {photo ? (
                  <div className="flex items-center gap-4"><img src={photo} alt="Your inspiration" className="size-24 rounded-xl object-cover" /><Button size="sm" variant="secondary" onClick={() => setPhoto(null)}><Trash2 size={16} />Remove</Button></div>
                ) : (
                  <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-ink/30 font-semibold hover:border-wine has-focus-visible:outline-2 has-focus-visible:outline-wine">
                    <ImagePlus size={19} />Add a photo
                    <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setPhoto(await readPhoto(f, 800)); } catch (x) { toast.error((x as Error).message); } }} />
                  </label>
                )}
              </div>
              <div className="rounded-2xl bg-mist p-5">
                <ul className="space-y-3 text-[15px]">{settings.policies.map((p) => <li key={p.title}><strong>{p.title}.</strong> <span className="text-soft">{p.body}</span></li>)}</ul>
                <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-ink/10 pt-4 font-semibold">
                  <input type="checkbox" checked={agreed} aria-invalid={err('agreed') ? true : undefined} aria-describedby="agree-err" onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-wine" />I accept the studio policies
                </label>
                {err('agreed') && <p id="agree-err" className="mt-2 text-sm font-medium text-alert">{errors.agreed}</p>}
              </div>
              <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>Submit</button>
            </form>
          )}
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start" aria-label="Your appointment">
          <div className="rounded-3xl bg-mist p-5">
            <div className="flex items-center gap-4"><span className="size-18 shrink-0 overflow-hidden rounded-xl"><StyleImage style={style} tone={sel.color} className="size-full" /></span><p className="font-display text-xl font-semibold">{style.name}</p></div>
            <dl className="mt-5 space-y-2.5 text-[15px] [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&_dd]:text-right [&_dd]:font-medium [&_dt]:text-soft">
              {q.size && <div><dt>Size</dt><dd>{q.size.name}</dd></div>}
              {q.length && <div><dt>Length</dt><dd>{q.length.name}</dd></div>}
              <div><dt>Color</dt><dd>{color}</dd></div>
              {q.extras.map((x) => <div key={x.id}><dt>{x.name}</dt><dd>+{money(x.price, settings.currency)}</dd></div>)}
              <div><dt>Time in the chair</dt><dd>{duration(q.minutes)}</dd></div>
              {chosen && <div><dt>When</dt><dd>{longDay(chosen.date)}, {time(chosen.start)}</dd></div>}
              <div className="border-t border-ink/10 pt-3 text-lg"><dt className="!text-ink">Total</dt><dd className="!font-bold tabular-nums">{money(q.price, settings.currency)}</dd></div>
              {deposit > 0 && <div><dt>Deposit</dt><dd className="tabular-nums">{money(deposit, settings.currency)}</dd></div>}
            </dl>
            {deposit > 0 && <p className="mt-3 text-sm text-soft">{settings.depositNote}</p>}
            <Button size="lg" className="mt-5 w-full max-lg:hidden" disabled={next.off} onClick={next.go}>{next.label}</Button>
          </div>
        </aside>
      </div>
      <div className="sticky bottom-0 z-20 -mx-4 mt-8 flex items-center justify-between gap-3 border-t bg-paper px-4 py-3 lg:hidden">
        <p className="min-w-0"><span className="block text-xl font-bold tabular-nums">{money(q.price, settings.currency)}</span><span className="block truncate text-sm text-soft">{chosen && step ? time(chosen.start) : duration(q.minutes)}</span></p>
        <Button disabled={next.off} onClick={next.go}>{next.label}</Button>
      </div>
    </div>
  );
}
