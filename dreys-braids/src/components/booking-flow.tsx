'use client';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { readPhoto } from '@/lib/browser';
import { ApiError, createBooking } from '@/lib/api';
import { dayState, depositFor, fromPrice } from '@/lib/engine';
import { money, time } from '@/lib/format';
import { own } from '@/lib/i18n';
import { useI18n } from '@/lib/use-i18n';
import { useNow, useReady, useStore } from '@/lib/store';
import type { Style } from '@/lib/types';
import { StyleImage } from './braid-art';
import { StyleOptions, fromQuery, useQuote } from './style-options';
import { TimePicker, type Slot } from './time-picker';
import { Button, Empty, Loading, TextArea, TextField, cx } from './ui';

export function BookingFlow() {
  const { t, lang, href } = useI18n();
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
      <h1 className="page-title">{t.book.which}</h1>
      {slug && <p className="mt-3 text-soft">{t.book.gone}</p>}
      {!live.length && <div className="mt-8"><Empty title={t.book.empty}><p>{t.book.emptyText}</p></Empty></div>}
      {categories.map((c) => {
        const list = live.filter((s) => s.categoryId === c.id);
        return list.length > 0 && (
          <section key={c.id} className="mt-9">
            <h2 className="mb-3 text-2xl">{own(c, 'name', lang)}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map((s) => (
                <button key={s.id} type="button" onClick={() => router.push(href(`/book?style=${s.slug}`))} className="flex items-center gap-4 rounded-2xl border border-ink/15 p-2 text-left transition-colors hover:border-wine">
                  <span className="size-18 shrink-0 overflow-hidden rounded-xl"><StyleImage style={s} className="size-full" /></span>
                  <span className="flex-1 font-semibold">{own(s, 'name', lang)}</span>
                  <span className="pr-3 text-soft tabular-nums">{t.common.from(money(fromPrice(s), settings.currency))}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const EMPTY = { name: '', phone: '', email: '', notes: '' };

function Steps({ style }: { style: Style }) {
  const { t, lang, href, duration, longDay } = useI18n();
  const name = own(style, 'name', lang);
  const { settings, availability, taken, refresh } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const now = useNow();
  const [sel, setSel] = useState(() => fromQuery(style, params));
  const q = useQuote(style, sel);
  const isFree = (s: Slot | null, minutes = q.minutes) => !!s && dayState({ date: s.date, minutes, availability, bookings: taken, now }).slots.includes(s.start);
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
  const color = `${t.hair[sel.color]} (${sel.color})`;

  useEffect(() => { if (moved.current) { window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); } moved.current = true; }, [step]);

  const digits = form.phone.replace(/\D/g, '');
  const errors = {
    name: form.name.trim() ? '' : t.book.errName,
    phone: digits.length >= 7 && digits.length <= 15 ? '' : t.book.errPhone,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? '' : t.book.errEmail,
    agreed: agreed ? '' : t.book.errAgree,
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : '') || undefined;
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async () => {
    if (!chosen) { setStep(1); return; }
    if (Object.values(errors).some(Boolean)) {
      setTried(true);
      setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSending(true);
    try {
      const b = await createBooking({
        slug: style.slug, sizeId: q.size?.id ?? '', lengthId: q.length?.id ?? '', addOnIds: q.extras.map((x) => x.id), color: sel.color, date: chosen.date, start: chosen.start,
        client: { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() }, notes: form.notes.trim(), photo, lang,
      });
      router.push(href(`/booking/${b.ref}?new=1`));
    } catch (e) {
      setSending(false);
      const taken = e instanceof ApiError && e.problem === 'taken';
      toast.error(taken ? t.book.taken : t.common.failed);
      await refresh().catch(() => {});
      if (taken) { setSlot(null); setStep(1); }
    }
  };

  const next = step === 0 ? { label: t.detail.choose, go: () => setStep(1), off: false }
    : step === 1 ? { label: t.book.continue, go: () => setStep(2), off: !chosen }
      : { label: settings.autoConfirm ? t.book.bookIt : t.book.request, go: submit, off: sending };

  return (
    <div className="wrap pt-5 md:pt-10">
      <ol className="mb-7 flex gap-2" aria-label={t.book.stepsLabel}>
        {t.book.steps.map((s, i) => (
          <li key={s} className="flex-1 sm:flex-none">
            <button type="button" disabled={i > step} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}
              className={cx('w-full border-t-4 pt-2 text-left text-sm font-semibold sm:w-40', i <= step ? 'border-wine text-ink' : 'border-line text-soft')}>{s}</button>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_21rem] lg:gap-14">
        <div className="min-w-0">
          <h1 ref={top} tabIndex={-1} className="mb-6 text-3xl outline-none md:text-4xl">{[name, t.book.when, t.book.details][step]}</h1>

          {step === 0 && <><StyleOptions style={style} sel={sel} onChange={setSel} /><Button variant="ghost" className="mt-6 -ml-4" onClick={() => router.push(href('/book'))}>{t.book.other}</Button></>}

          {step === 1 && <TimePicker minutes={q.minutes} value={chosen} onPick={setSlot} />}

          {step === 2 && (
            <form ref={formRef} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="max-w-xl space-y-5">
              {!chosen && <p role="alert" className="rounded-2xl bg-honey-pale p-4">{t.book.lost} <button type="button" className="font-semibold underline" onClick={() => setStep(1)}>{t.book.another}</button></p>}
              <TextField label={t.book.name} autoComplete="name" value={form.name} onChange={set('name')} error={err('name')} />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label={t.book.phone} type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={err('phone')} />
                <TextField label={t.book.email} type="email" autoComplete="email" value={form.email} onChange={set('email')} error={err('email')} />
              </div>
              <TextArea label={t.book.notes} hint={t.book.notesHint} maxLength={600} value={form.notes} onChange={set('notes')} />
              <div>
                <p className="mb-1.5 text-sm font-semibold">{t.book.photo}</p>
                {photo ? (
                  <div className="flex items-center gap-4"><img src={photo} alt={t.book.photoAlt} className="size-24 rounded-xl object-cover" /><Button size="sm" variant="secondary" onClick={() => setPhoto(null)}><Trash2 size={16} />{t.common.remove}</Button></div>
                ) : (
                  <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-ink/30 font-semibold hover:border-wine has-focus-visible:outline-2 has-focus-visible:outline-wine">
                    <ImagePlus size={19} />{t.book.addPhoto}
                    <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setPhoto(await readPhoto(f, 800)); } catch { toast.error(t.book.photoFailed); } }} />
                  </label>
                )}
                <p className="mt-1.5 text-sm text-soft">{t.book.photoHint}</p>
              </div>
              <div className="rounded-2xl bg-mist p-5">
                <ul className="space-y-3 text-[15px]">{settings.policies.map((p) => <li key={p.title}><strong>{own(p, 'title', lang)}.</strong> <span className="text-soft">{own(p, 'body', lang)}</span></li>)}</ul>
                <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-ink/10 pt-4 font-semibold">
                  <input type="checkbox" checked={agreed} aria-invalid={err('agreed') ? true : undefined} aria-describedby="agree-err" onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-wine" />{t.book.agree}
                </label>
                {err('agreed') && <p id="agree-err" className="mt-2 text-sm font-medium text-alert">{errors.agreed}</p>}
              </div>
              <p className="text-sm text-soft">{t.book.privacy} <a href={href('/privacy')} target="_blank" rel="noreferrer" className="font-semibold text-wine underline underline-offset-4">{t.meta.privacy.toLowerCase()}</a>.</p>
              <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>{t.book.request}</button>
            </form>
          )}
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start" aria-label={t.book.summary}>
          <div className="rounded-3xl bg-mist p-5">
            <div className="flex items-center gap-4"><span className="size-18 shrink-0 overflow-hidden rounded-xl"><StyleImage style={style} tone={sel.color} className="size-full" /></span><p className="font-display text-xl font-semibold">{name}</p></div>
            <dl className="mt-5 space-y-2.5 text-[15px] [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&_dd]:text-right [&_dd]:font-medium [&_dt]:text-soft">
              {q.size && <div><dt>{t.options.size}</dt><dd>{own(q.size, 'name', lang)}</dd></div>}
              {q.length && <div><dt>{t.options.length}</dt><dd>{own(q.length, 'name', lang)}</dd></div>}
              <div><dt>{t.options.color}</dt><dd>{color}</dd></div>
              {q.extras.map((x) => <div key={x.id}><dt>{own(x, 'name', lang)}</dt><dd>+{money(x.price, settings.currency)}</dd></div>)}
              <div><dt>{t.book.time}</dt><dd>{duration(q.minutes)}</dd></div>
              {chosen && <div><dt>{t.book.whenLabel}</dt><dd>{longDay(chosen.date)}, {time(chosen.start)}</dd></div>}
              <div className="border-t border-ink/10 pt-3 text-lg"><dt className="!text-ink">{t.book.total}</dt><dd className="!font-bold tabular-nums">{money(q.price, settings.currency)}</dd></div>
              {deposit > 0 && <div><dt>{t.book.deposit}</dt><dd className="tabular-nums">{money(deposit, settings.currency)}</dd></div>}
            </dl>
            {deposit > 0 && <p className="mt-3 text-sm text-soft">{own(settings, 'depositNote', lang)}</p>}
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
