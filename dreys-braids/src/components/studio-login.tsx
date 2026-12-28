'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { auth, type Access } from '@/lib/studio-store';
import { Wordmark } from './site-shell';
import { Button, Loading, TextField } from './ui';

const MIN = 10;

const ShowPassword = ({ on, set }: { on: boolean; set: (v: boolean) => void }) =>
  <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5"><input type="checkbox" className="size-5 accent-wine" checked={on} onChange={(e) => set(e.target.checked)} />Show password</label>;

/** Two matching fields for a new password. Used after a reset email and in Settings. */
export function NewPassword({ onDone }: { onDone?: () => void }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (a.length < MIN) { setError(`Use at least ${MIN} characters.`); return; }
    if (a !== b) { setError('The two passwords are different.'); return; }
    setBusy(true);
    const { error: failed } = await auth.updateUser({ password: a });
    setBusy(false);
    if (failed) { setError(failed.message); return; }
    setA(''); setB(''); setError('');
    toast.success('Password changed', { description: 'Use the new one next time you sign in.' });
    onDone?.();
  };
  return (
    <form className="space-y-4" onSubmit={save}>
      <TextField label="New password" hint={`At least ${MIN} characters.`} type={show ? 'text' : 'password'} autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} />
      <TextField label="New password again" type={show ? 'text' : 'password'} autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} error={error || undefined} />
      <ShowPassword on={show} set={setShow} />
      <Button type="submit" variant="secondary" busy={busy} disabled={!a}>Change password</Button>
    </form>
  );
}

export function StudioLogin({ access, onDone }: { access: Exclude<Access, 'in'>; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [sentTo, setSentTo] = useState('');
  if (access === 'checking') return <Loading />;

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(''); setSentTo('');
    const { error: failed } = await auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (failed) setError(failed.status === 400 ? 'That email and password don’t match.' : 'Could not sign in. Check your connection and try again.');
  };
  const forgot = async () => {
    if (!email.trim()) { setError('Type your email above first, then press “Forgot password?” again.'); return; }
    setError('');
    const { error: failed } = await auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/studio` });
    if (failed) setError('The email could not be sent. Wait a minute and try again.');
    else setSentTo(email.trim());
  };

  return (
    <main className="mx-auto max-w-sm px-4 pt-16 md:pt-28">
      <Wordmark />
      {access === 'recovery' ? <><h1 className="mb-6 mt-8 text-4xl">Set a new password</h1><NewPassword onDone={onDone} /></>
        : access === 'stranger' ? <><h1 className="mt-8 text-4xl">No access</h1><p className="mt-3 text-soft">This account isn’t the studio’s.</p><Button className="mt-6" onClick={() => auth.signOut()}>Sign out</Button></>
          : (
            <>
              <h1 className="mt-8 text-4xl">Studio</h1><p className="mb-6 mt-2 text-soft">Sign in to manage bookings, styles and hours.</p>
              <form className="space-y-4" onSubmit={signIn}>
                <TextField label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
                <TextField label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={error || undefined} />
                <ShowPassword on={show} set={setShow} />
                <div className="flex items-center justify-between gap-3"><Button type="submit" busy={busy}>Sign in</Button><Button variant="ghost" onClick={forgot}>Forgot password?</Button></div>
                {sentTo && <p role="status" className="rounded-2xl bg-mist p-4">If {sentTo} has an account, an email with a link to set a new password is on its way. It can take a few minutes; check your spam folder too.</p>}
                <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-wine underline underline-offset-4">Looking to book? Go to the booking site</Link>
              </form>
            </>
          )}
    </main>
  );
}
