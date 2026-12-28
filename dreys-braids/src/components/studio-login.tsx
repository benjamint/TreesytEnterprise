'use client';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { auth, type Access } from '@/lib/studio-store';
import { Wordmark } from './site-shell';
import { Button, Loading, TextField } from './ui';

const MIN = 10;

/** Two matching fields for a new password. Used after a reset email and in Settings. */
export function NewPassword({ onDone }: { onDone?: () => void }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (a.length < MIN) { setError(`Use at least ${MIN} characters.`); return; }
    if (a !== b) { setError('The two passwords are different.'); return; }
    setBusy(true);
    const { error: failed } = await auth.updateUser({ password: a });
    setBusy(false);
    if (failed) { setError(failed.message); return; }
    setA(''); setB(''); setError('');
    toast.success('Password changed');
    onDone?.();
  };
  return (
    <form className="space-y-4" onSubmit={save}>
      <TextField label="New password" type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} />
      <TextField label="New password again" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} error={error || undefined} />
      <Button type="submit" variant="secondary" disabled={busy || !a}>Change password</Button>
    </form>
  );
}

export function StudioLogin({ access, onDone }: { access: Exclude<Access, 'in'>; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (access === 'checking') return <Loading />;

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const { error: failed } = await auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (failed) setError(failed.status === 400 ? 'That email and password don’t match.' : 'Could not sign in. Check your connection and try again.');
  };
  const forgot = async () => {
    if (!email.trim()) { setError('Type your email first.'); return; }
    setError('');
    const { error: failed } = await auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/studio` });
    if (failed) setError('The email could not be sent. Wait a minute and try again.');
    else toast.success('If that email has an account, a link to set a new password is on its way.');
  };

  return (
    <main className="mx-auto max-w-sm px-4 pt-16 md:pt-28">
      <Wordmark />
      {access === 'recovery' ? <><h1 className="mb-6 mt-8 text-4xl">Set a new password</h1><NewPassword onDone={onDone} /></>
        : access === 'stranger' ? <><h1 className="mt-8 text-4xl">No access</h1><p className="mt-3 text-soft">This account isn’t the studio’s.</p><Button className="mt-6" onClick={() => auth.signOut()}>Sign out</Button></>
          : (
            <>
              <h1 className="mb-6 mt-8 text-4xl">Studio</h1>
              <form className="space-y-4" onSubmit={signIn}>
                <TextField label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
                <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={error || undefined} />
                <div className="flex items-center justify-between gap-3"><Button type="submit" disabled={busy}>Sign in</Button><Button variant="ghost" onClick={forgot}>Forgot password?</Button></div>
              </form>
            </>
          )}
    </main>
  );
}
