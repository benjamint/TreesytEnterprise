/** The wording and look of every email. Pure, so it can be tested and previewed without sending. */
export type Kind = 'received' | 'confirmed' | 'moved' | 'cancelled' | 'reminder' | 'new' | 'client_moved' | 'client_cancelled';
export type Email = {
  id: string; kind: Kind; to: string[]; replyTo: string | null; studio: string; currency: string; depositNote: string; lang: 'en' | 'hu'; status: string; ref: string;
  names: { styleName: string; sizeName: string; lengthName: string; addOnNames: string[] };
  date: string; start: number; minutes: number; price: number; deposit: number; notice: number; address: string;
  client: { name: string; phone: string; email: string; color: string; notes: string; photo: boolean } | null;
};

// Small copies of src/lib/format.ts: this folder is deployed on its own.
const time = (m: number) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`;
const longDay = (d: string, lang: string) => new Intl.DateTimeFormat(lang === 'hu' ? 'hu-HU' : 'en-GB', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const money = (n: number, currency: string) => new Intl.NumberFormat(currency === 'HUF' ? 'hu-HU' : 'en-GB', { style: 'currency', currency, useGrouping: true, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
const duration = (m: number, lang: string) => {
  const [hr, min] = lang === 'hu' ? ['óra', 'perc'] : ['hr', 'min'];
  return [m >= 60 && `${Math.floor(m / 60)} ${hr}`, m % 60 > 0 && `${m % 60} ${min}`].filter(Boolean).join(' ');
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TEXT = {
  en: {
    when: 'When', style: 'Style', options: 'Options', time: 'Time in the chair', total: 'Total', deposit: 'Deposit', address: 'Address', ref: 'Reference',
    open: 'See my booking', keep: (h: number) => `You can move or cancel your appointment on that page until ${h} hours before it starts.`, again: 'Book another time', privacy: 'How we handle your details',
    received: ['We got your request', 'Your time is held while Drey looks at your request. You will get another email when it is confirmed.'],
    confirmed: ["You're booked", 'Your appointment is confirmed. See you soon.'],
    movedPending: ['Your new time is requested', 'We have your new time. You will get another email when it is confirmed.'],
    moved: ['Your appointment has moved', 'Here is your new time.'],
    cancelled: ['Your booking is cancelled', 'This appointment is no longer in the calendar.'],
    reminder: ['See you soon', 'A reminder about your appointment. Please check how to prepare on the style page.'],
  },
  hu: {
    when: 'Időpont', style: 'Frizura', options: 'Részletek', time: 'Időtartam', total: 'Végösszeg', deposit: 'Foglaló', address: 'Cím', ref: 'Foglalási kód',
    open: 'Foglalásom megnyitása', keep: (h: number) => `Ezen az oldalon az időpont előtt ${h} óráig áthelyezheted vagy lemondhatod a foglalásod.`, again: 'Új időpontot foglalok', privacy: 'Így kezeljük az adataidat',
    received: ['Megkaptuk a kérésed', 'Fenntartjuk az időpontot, amíg Drey átnézi a kérésed. Újabb e-mailt küldünk, amikor visszaigazolta.'],
    confirmed: ['Megvan az időpontod', 'A foglalásodat visszaigazoltuk. Hamarosan találkozunk!'],
    movedPending: ['Megkaptuk az új időpontot', 'Újabb e-mailt küldünk, amikor Drey visszaigazolta.'],
    moved: ['Áthelyeztük a foglalásod', 'Itt az új időpontod.'],
    cancelled: ['A foglalásodat töröltük', 'Ez az időpont már nem szerepel a naptárban.'],
    reminder: ['Hamarosan találkozunk', 'Emlékeztető a foglalásodról. Kérjük, nézd meg a frizura oldalán, hogyan készülj.'],
  },
} as const;

export function render(e: Email, site: string): { subject: string; html: string; text: string } {
  const t = TEXT[e.lang];
  const when = `${longDay(e.date, e.lang)}, ${time(e.start)}`;
  const options = [e.names.sizeName, e.names.lengthName, ...e.names.addOnNames].filter(Boolean).join(', ');
  let title: string, body: string, button: [string, string], subject: string, foot = '', privacy = '';
  const rows: [string, string][] = [[t.when, when], [t.style, e.names.styleName], [t.options, options]];

  if (e.client) {
    const c = e.client;
    title = e.kind === 'new' ? (e.status === 'pending' ? 'New booking request' : 'New booking') : e.kind === 'client_moved' ? 'A client moved their appointment' : 'A client cancelled';
    body = e.status === 'pending' ? 'Confirm or decline it in your studio.' : e.kind === 'client_cancelled' ? 'The time is free again.' : 'It is in your calendar.';
    subject = `${title}: ${c.name}, ${when}`;
    button = ['Open the studio', `${site}/studio`];
    rows.unshift(['Client', c.name], ['Phone', c.phone], ['Email', c.email]);
    rows.push(['Hair color', c.color], [t.time, duration(e.minutes, e.lang)], [t.total, money(e.price, e.currency)]);
    if (c.notes) rows.push(['Notes', c.notes]);
    if (c.photo) rows.push(['Photo', 'Added. See it in the studio.']);
  } else {
    const key = e.kind === 'moved' && e.status === 'pending' ? 'movedPending' : (e.kind as 'received' | 'confirmed' | 'moved' | 'cancelled' | 'reminder');
    [title, body] = t[key];
    subject = `${title}: ${when}`;
    const base = e.lang === 'hu' ? `${site}/hu` : site;
    privacy = `${base}/privacy`;
    if (e.kind === 'cancelled') button = [t.again, `${base}/styles`];
    else {
      button = [t.open, `${base}/booking/${e.ref}`];
      if (e.kind !== 'reminder') foot = t.keep(e.notice);
      rows.push([t.time, duration(e.minutes, e.lang)], [t.total, money(e.price, e.currency)]);
      if (e.deposit > 0) rows.push([t.deposit, money(e.deposit, e.currency)]);
      if (e.address) rows.push([t.address, e.address]);
      if (e.kind === 'received' && e.deposit > 0 && e.depositNote) body += ` ${e.depositNote}`;
    }
  }
  rows.push([t.ref, e.ref]);
  const shown = rows.filter(([, v]) => v);
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#21121a";
  const html = `<!doctype html><html lang="${e.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#ffffff;${font}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;text-align:left"><tr><td style="${font}">
<p style="margin:0 0 28px;font-size:18px;font-weight:700">${esc(e.studio)}</p>
<h1 style="margin:0 0 12px;font-size:30px;line-height:1.15">${esc(title)}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${esc(body)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faeef0;border-radius:20px"><tr><td style="padding:14px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${shown.map(([k, v]) => `<tr><td valign="top" style="${font};padding:8px 16px 8px 0;font-size:15px;color:#6b5660">${esc(k)}</td><td valign="top" align="right" style="${font};padding:8px 0;font-size:15px;font-weight:600;white-space:pre-line">${esc(v)}</td></tr>`).join('\n')}
</table></td></tr></table>
<p style="margin:28px 0"><a href="${esc(button[1])}" style="display:inline-block;background:#7d1a3b;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:14px 26px;border-radius:999px">${esc(button[0])}</a></p>
${foot ? `<p style="margin:0;font-size:14px;line-height:1.5;color:#6b5660">${esc(foot)}</p>` : ''}
${privacy ? `<p style="margin:16px 0 0;font-size:14px"><a href="${esc(privacy)}" style="color:#6b5660">${esc(t.privacy)}</a></p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  const text = [title, '', body, '', ...shown.map(([k, v]) => `${k}: ${v}`), '', `${button[0]}: ${button[1]}`, ...(foot ? ['', foot] : []), ...(privacy ? ['', `${t.privacy}: ${privacy}`] : []), '', e.studio].join('\n');
  return { subject: subject.replace(/\s+/g, ' '), html, text };
}
