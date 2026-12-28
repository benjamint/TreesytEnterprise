'use client';
import { ChevronLeft, Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { download } from '@/lib/browser';
import { holdsSlot } from '@/lib/engine';
import { day } from '@/lib/format';
import { KEEP_MONTHS, people, personalData, privacyReady } from '@/lib/privacy';
import { useNow } from '@/lib/store';
import { attempt, useStudio } from '@/lib/studio-store';
import type { Booking, Settings } from '@/lib/types';
import { SaveBar, done, useDraft } from './studio-kit';
import { PageTitle } from './studio-shell';
import { Button, Dialog, Select, TextField } from './ui';

const LINK = 'font-semibold text-wine underline underline-offset-4';

export function PrivacyPage() {
  const { settings, bookings, saveSettings, eraseClients } = useStudio();
  const now = useNow();
  const { draft: s, dirty, change, merged, reset } = useDraft<Settings>(settings);
  const p = s.privacy ?? {}, set = (x: NonNullable<Settings['privacy']>) => change({ privacy: { ...p, ...x } });
  const [q, setQ] = useState('');
  const [asking, setAsking] = useState<Booking[] | null>(null);
  const found = people(bookings, q);
  const coming = (list: Booking[]) => list.some((b) => holdsSlot(b) && (b.date > now.date || (b.date === now.date && b.start + b.minutes > now.minutes)));
  const email = p.email?.trim() ?? '', badEmail = !!email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const H = 'text-2xl';
  return (
    <div className="max-w-3xl">
      <Link href="/studio/settings" className="mb-3 inline-flex min-h-11 items-center gap-1 font-medium text-soft hover:text-ink"><ChevronLeft size={18} />Settings</Link>
      <PageTitle title="Privacy" intro="Your clients trust you with their details, and EU law protects them, also for a small side business. Most of the work here happens by itself.">
        <a href="/privacy" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-wine">See your privacy notice<ExternalLink size={16} /></a>
      </PageTitle>
      <div className="space-y-12">
        <section className="space-y-5">
          <div><h2 className={H}>Who clients can contact</h2><p className="mt-1 text-soft">The law says your privacy notice must show who you are and how to reach you.</p></div>
          {!privacyReady(settings) && <p className="rounded-2xl bg-honey-pale p-4">Your privacy notice isn’t complete yet. Fill in these three before you take bookings.</p>}
          <TextField label="Your full name" hint="Your own name, not only the studio’s." value={p.name ?? ''} onChange={(e) => set({ name: e.target.value })} />
          <TextField label="Postal address" hint="Public: everyone can read it in your privacy notice. If you don’t want to show your home, ask your accountant which address you may use." value={p.address ?? ''} onChange={(e) => set({ address: e.target.value })} />
          <TextField label="Email for privacy questions" type="email" hint={settings.email ? `Public. Blank uses ${settings.email}.` : 'Public.'} error={badEmail ? 'Check the email address.' : undefined} value={p.email ?? ''} onChange={(e) => set({ email: e.target.value })} />
          <TextField label="Tax or registration number (if you have one)" hint="Public. Leave blank if you have none. Unsure if you need to register for paid work? Ask an accountant or NAV, the tax office." value={p.taxId ?? ''} onChange={(e) => set({ taxId: e.target.value })} />
        </section>
        <section className="space-y-5">
          <div><h2 className={H}>What is deleted by itself</h2><p className="mt-1 text-soft">Every night. The style, price and date stay, so your own figures stay right.</p></div>
          <Select label="Delete names, contact details and notes" hint="Keep it as short as you can. Your privacy notice shows what you choose." value={p.keepMonths ?? KEEP_MONTHS} onChange={(e) => set({ keepMonths: Number(e.target.value) })}>{[3, 6, 12, 18, 24].map((n) => <option key={n} value={n}>{n} months after the appointment</option>)}</Select>
          <p>Photos clients send you are deleted 30 days after their appointment.</p>
        </section>
        <section>
          <h2 className={H}>When a client asks for their details</h2>
          <p className="mt-1 text-soft">Clients may ask for a copy, or ask you to delete everything. Answer within a month. First make sure it’s really them, for example by asking for their booking reference.</p>
          <label className="relative mt-4 block"><span className="mb-1.5 block text-sm font-semibold">Find a client</span><Search size={18} aria-hidden className="pointer-events-none absolute bottom-3 left-4 text-soft" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, phone or reference" className="h-11 w-full rounded-xl border border-ink/20 bg-paper pl-11 pr-4" /></label>
          <div role="status" className="mt-3">{q.trim().length >= 3 && !found.length && <p className="rounded-2xl bg-mist p-4 text-soft">Nothing is stored under that. Try their phone number or email too.</p>}</div>
          <ul className="divide-y">
            {found.map((list) => {
              const c = list[0].client;
              return (
                <li key={list[0].id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0"><p className="font-semibold">{c.name}</p><p className="break-words text-sm text-soft">{[c.email, c.phone].filter(Boolean).join(', ') || 'No contact details'}</p><p className="text-sm text-soft">{list.length === 1 ? `1 booking, ${day(list[0].date)}` : `${list.length} bookings`}</p></div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => { download('my-booking-details.json', personalData(settings, list), 'application/json'); done('Copy downloaded', { description: `Send the file to ${c.name}.${list.some((b) => b.photo) ? ' Their photo isn’t in it: open the booking to get it.' : ''}` }); }}><Download size={16} />Download a copy</Button>
                    <Button size="sm" variant="danger" onClick={() => setAsking(list)}><Trash2 size={16} />Delete</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2 className={H}>What you still do yourself</h2>
          <ul className="mt-4 list-disc space-y-3 pl-5">
            <li><strong>Clear your own inbox and chats.</strong> Booking emails, WhatsApp and Instagram messages also hold client details. Delete old ones, and theirs when they ask.</li>
            <li><strong>Ask before you post a client’s photo.</strong> Get a yes in writing, a message is enough, and take the photo down if they change their mind. For a child, ask the parent.</li>
            <li><strong>Don’t write down health details.</strong> Talk about allergies and scalp problems in person.</li>
            <li><strong>Protect your login.</strong> Use a password you use nowhere else, and lock your phone.</li>
            <li><strong>If details leak or your phone is stolen, act the same day.</strong> Change your password. If clients could be harmed, you have 72 hours to report it to <a href="https://naih.hu" target="_blank" rel="noreferrer" className={LINK}>NAIH</a>, the Hungarian data protection authority.</li>
          </ul>
        </section>
      </div>
      <SaveBar label="Save" dirty={dirty} problem={badEmail ? 'Check the email address.' : ''} onDiscard={reset} onSave={async () => {
        const next = merged(), v = next.privacy ?? {};
        const saved = { ...next, privacy: { ...v, taxId: v.taxId?.trim() ?? '', name: v.name?.trim() ?? '', address: v.address?.trim() ?? '', email: v.email?.trim() ?? '' } };
        if (!await attempt(() => saveSettings(saved))) return;
        reset(); done('Privacy details saved', { description: privacyReady(saved) ? 'Your privacy notice shows them within a minute or two.' : 'Your notice still misses your name, address or email.', action: { label: 'See notice', onClick: () => window.open('/privacy', '_blank') } });
      }} />
      <Dialog open={!!asking} onClose={() => setAsking(null)} title={asking && coming(asking) ? 'Cancel their appointment first' : `Delete ${asking?.[0].client.name}’s details?`}>
        {asking && (coming(asking) ? <><p className="text-soft">{asking[0].client.name} still has an appointment coming up, and you need their details for it. Cancel it under Bookings, or delete the details afterwards.</p><Button className="mt-6" variant="secondary" onClick={() => setAsking(null)}>OK</Button></>
          : <><p className="text-soft">Their name, contact details, notes and photos are removed from {asking.length === 1 ? 'this booking' : `these ${asking.length} bookings`}. This can’t be undone. Download a copy first if they asked for one.</p>
            <div className="mt-6 flex flex-wrap gap-2"><Button variant="danger" onClick={async () => { const name = asking[0].client.name; if (!await attempt(() => eraseClients(asking))) return; setAsking(null); setQ(''); done(`${name}’s details are deleted`, { description: 'Now delete their emails and chats too, and tell them it’s done.' }); }}>Delete details</Button><Button variant="ghost" onClick={() => setAsking(null)}>Keep them</Button></div></>)}
      </Dialog>
    </div>
  );
}
