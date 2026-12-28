'use client';
import { LoaderCircle, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type MouseEvent, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useI18n } from '@/lib/use-i18n';
import type { BookingStatus } from '@/lib/types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const VARIANTS = {
  primary: 'bg-wine text-white hover:bg-wine-deep disabled:bg-line disabled:text-soft',
  secondary: 'border border-ink/20 bg-paper hover:border-ink disabled:text-soft disabled:hover:border-ink/20',
  ghost: 'hover:bg-mist disabled:text-soft/50 disabled:hover:bg-transparent',
  danger: 'border border-alert/40 text-alert hover:bg-alert hover:text-white',
};
type Look = { variant?: keyof typeof VARIANTS; size?: 'sm' | 'md' | 'lg' };
export const buttonClass = ({ variant = 'primary', size = 'md' }: Look = {}, extra = '') =>
  cx('inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-colors',
    { sm: 'min-h-9 px-3.5 text-sm', md: 'min-h-11 px-5 text-[15px]', lg: 'min-h-13 px-7 text-base' }[size], VARIANTS[variant], extra);

type Press = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { onClick?: (e: MouseEvent<HTMLButtonElement>) => unknown };
/** Can't be pressed again while the work its `onClick` started is still running. */
export function Button({ variant, size, className, type = 'button', onClick, disabled, busy: working, children, ...p }: Press & Look & { busy?: boolean }) {
  const [pressed, setBusy] = useState(false);
  const busy = pressed || working;
  const press = async (e: MouseEvent<HTMLButtonElement>) => {
    const work = onClick?.(e);
    if (!(work instanceof Promise)) return;
    setBusy(true);
    try { await work; } finally { setBusy(false); }
  };
  return <button type={type} className={buttonClass({ variant, size }, className)} disabled={disabled || busy} aria-busy={busy || undefined} onClick={press} {...p}>{busy && <LoaderCircle size={17} aria-hidden className="animate-spin" />}{children}</button>;
}
export function ButtonLink({ variant, size, className, href, children }: Look & { className?: string; href: string; children: ReactNode }) {
  return <Link href={href} className={buttonClass({ variant, size }, className)}>{children}</Link>;
}
export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={cx('inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-mist disabled:opacity-30 disabled:hover:bg-transparent', className)} {...p} />;
}

const FIELD = 'w-full rounded-xl border border-ink/20 bg-paper px-3.5 text-base outline-offset-0 placeholder:text-soft/70 aria-invalid:border-alert';

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      {children({ id, ...(hint || error ? { 'aria-describedby': `${id}-h` } : {}), ...(error ? { 'aria-invalid': true } : {}) })}
      {(error || hint) && <p id={`${id}-h`} className={cx('mt-1.5 text-sm', error ? 'font-medium text-alert' : 'text-soft')}>{error || hint}</p>}
    </div>
  );
}
type Common = { label: string; hint?: ReactNode; error?: string };
export function TextField({ label, hint, error, className, ...p }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return <Field label={label} hint={hint} error={error}>{(a) => <input {...a} {...p} className={cx(FIELD, 'h-11', className)} />}</Field>;
}
export function NumberField({ label, hint, value, onValue, min = 0, ...p }: Common & { value: number; onValue: (n: number) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  // Holds what is being typed, so the box can be empty for a moment instead of jumping to the lowest number.
  const [typed, setTyped] = useState<string | null>(null);
  return <TextField label={label} hint={hint} type="number" inputMode="decimal" min={min} value={typed ?? String(value)} onFocus={(e) => e.target.select()} onBlur={() => setTyped(null)}
    onChange={(e) => { setTyped(e.target.value); onValue(Math.max(Number(min), Number(e.target.value) || 0)); }} {...p} />;
}
export function TextArea({ label, hint, error, ...p }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Field label={label} hint={hint} error={error}>{(a) => <textarea rows={4} {...a} {...p} className={cx(FIELD, 'py-2.5')} />}</Field>;
}
export function Select({ label, hint, error, children, ...p }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return <Field label={label} hint={hint} error={error}>{(a) => <select {...a} {...p} className={cx(FIELD, 'h-11')}>{children}</select>}</Field>;
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-soft">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-ink/25 transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-wine peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-wine" />
    </label>
  );
}

export function StatusTag({ status }: { status: BookingStatus }) {
  const { t } = useI18n();
  const c = { pending: 'bg-honey-pale text-[#6b4300]', confirmed: 'bg-leaf-pale text-leaf', completed: 'bg-mist text-soft', cancelled: 'bg-mist text-soft line-through', no_show: 'bg-blush text-wine' }[status];
  return <span className={cx('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold', c)}>{t.status[status]}</span>;
}

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={id} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={cx('max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl bg-paper text-ink', wide ? 'max-w-2xl' : 'max-w-md')}>
      {open && (
        <div className="p-5 sm:p-7">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={id} className="text-2xl">{title}</h2>
            <IconButton label={t.common.close} onClick={onClose} className="-mr-2 -mt-1.5"><X size={20} /></IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="rounded-3xl bg-mist px-6 py-14 text-center"><h3 className="text-xl">{title}</h3>{children && <div className="mx-auto mt-2 max-w-md text-soft">{children}</div>}</div>;
}
export function Loading() {
  const { t } = useI18n();
  return <div className="wrap py-24 text-soft" role="status">{t.common.loading}</div>;
}
