// Sends the emails waiting in private.emails, through Resend. It takes no input and each email goes out once, so
// calling it from outside does nothing the schedule wouldn't do a minute later; that is why it needs no login.
// Secrets: RESEND_API_KEY. Optional: EMAIL_FROM (address only) and SITE_URL.
import { render, type Email } from './render.ts';

const env = (k: string, fallback = '') => Deno.env.get(k) ?? fallback;

async function db<T>(name: string, body: object): Promise<T> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function send(e: Email, key: string): Promise<string | null> {
  try {
    const { subject, html, text } = render(e, env('SITE_URL', 'https://www.dreysbraids.com'));
    const from = `"${e.studio.replace(/["\\\r\n]/g, '')}" <${env('EMAIL_FROM', 'bookings@dreysbraids.com')}>`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      // The same id on a retry stops Resend from sending twice.
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': e.id },
      body: JSON.stringify({ from, to: e.to, subject, html, text, ...(e.replyTo ? { reply_to: e.replyTo } : {}) }),
    });
    return res.ok ? null : `${res.status} ${await res.text()}`;
  } catch (x) { return String(x); }
}

Deno.serve(async () => {
  const key = env('RESEND_API_KEY');
  if (!key) return Response.json({ ready: false });
  let sent = 0, failed = 0;
  for (const e of await db<Email[]>('claim_emails', {})) {
    const problem = await send(e, key);
    if (problem) { failed += 1; console.error(e.kind, problem); } else sent += 1;
    await db('finish_email', { email_id: e.id, problem });
    // Resend allows a few requests a second.
    await new Promise((r) => setTimeout(r, 600));
  }
  return Response.json({ ready: true, sent, failed });
});
