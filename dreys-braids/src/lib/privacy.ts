import type { Lang } from './i18n';
import type { Booking, Settings } from './types';

export const KEEP_MONTHS = 12;
/** Change this whenever the wording below changes. */
const UPDATED = { en: '28 December 2026', hu: '2026. december 28.' };

/** Who is responsible and how to reach them, as shown to clients. */
export const controller = (s: Settings) => ({
  name: s.privacy?.name?.trim() || s.name, address: s.privacy?.address?.trim() ?? '', taxId: s.privacy?.taxId?.trim() ?? '',
  email: s.privacy?.email?.trim() || s.email.trim(), phone: s.phone.trim(), months: s.privacy?.keepMonths ?? KEEP_MONTHS,
});
/** The law asks for a real name, a postal address and an email address. */
export const privacyReady = (s: Settings) => !!(s.privacy?.name?.trim() && s.privacy.address?.trim() && controller(s).email);

/** Hungary's e-commerce act (2001/CVIII) wants visitors to see who hosts the site. */
const HOST = 'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, USA, privacy@vercel.com';

type Section = { title: string; text?: string[]; list?: string[] };

/** The privacy notice (GDPR, articles 13 and 14). What it says about deleting is done by supabase/migrations/*_privacy.sql. */
export function privacyNotice(s: Settings, lang: Lang): { intro: string; updated: string; sections: Section[] } {
  const c = controller(s);
  const contact = (labels: [string, string, string, string]) => [c.name + (c.name === s.name ? '' : ` (${s.name})`), c.address && `${labels[0]}: ${c.address}`, c.email && `${labels[1]}: ${c.email}`, c.phone && `${labels[2]}: ${c.phone}`, c.taxId && `${labels[3]}: ${c.taxId}`].filter((x) => !!x) as string[];
  if (lang === 'hu') return {
    updated: `Utolsó módosítás: ${UPDATED.hu}`,
    intro: 'Csak annyi adatot kérünk, amennyi az időpontodhoz kell. Nem adjuk el, nem küldünk reklámot, és nem követünk az interneten.',
    sections: [
      { title: 'Ki üzemelteti az oldalt és kezeli az adataidat?', list: contact(['Cím', 'E-mail', 'Telefon', 'Adószám vagy nyilvántartási szám']), text: ['Az adataiddal kapcsolatos bármilyen kéréssel ide fordulhatsz.', `A weboldal tárhelyszolgáltatója: ${HOST}.`] },
      { title: 'Milyen adatokat kezelünk, és miért?', list: [
        'Név, telefonszám, e-mail-cím és a foglalás részletei: hogy megtarthassuk az időpontodat, visszaigazolást és emlékeztetőt küldjünk, és elérjünk, ha valami változik. Jogalap: a kérésedre létrejövő megállapodás előkészítése és teljesítése (GDPR 6. cikk (1) bekezdés b) pont).',
        'Megjegyzés és inspirációs fotó, ha megadod: hogy felkészülhessünk a frizurára. Nem kötelező. Jogalap: ugyanaz a megállapodás.',
        `Korábbi foglalások: hogy új időpontnál ne kelljen mindent újra megadnod, és rendezni tudjuk az utólagos kérdéseket. Jogalap: jogos érdekünk (6. cikk (1) bekezdés f) pont), amely ellen tiltakozhatsz.`,
        'Műszaki adatok, például IP-cím, az oldal látogatásakor: a tárhelyszolgáltatóink naplózzák, hogy az oldal működjön és biztonságos legyen. Jogalap: jogos érdekünk.',
        'Számlázási vagy adózási adatok, ha a törvény előírja. Jogalap: jogi kötelezettség (6. cikk (1) bekezdés c) pont).',
      ], text: ['Név és telefonszám nélkül nem tudunk időpontot adni, online foglaláshoz pedig e-mail-cím is kell. Ha telefonon vagy üzenetben foglalsz, az adataidat tőled kapjuk, és mi írjuk be a naptárba.'] },
      { title: 'Egészségügyi adatok', text: ['Kérjük, ne írj egészségügyi információt, például allergiát vagy bőrproblémát a foglalásba. Ezt elég személyesen elmondani az időpont kezdetén; nem jegyezzük fel.'] },
      { title: 'Meddig őrizzük meg?', list: [
        `A nevedet, az elérhetőségeidet és a megjegyzésedet az időpont után ${c.months} hónappal automatikusan töröljük. Ami marad (frizura, ár, dátum), abból már nem derül ki, ki vagy.`,
        'Az inspirációs fotót az időpont után 30 nappal töröljük.',
        'Az elküldött e-mailek másolatát az e-mail-szolgáltatónk 30 napig őrzi. A stúdió saját postafiókjába érkezett értesítéseket kézzel töröljük, legkésőbb a foglalás adataival együtt.',
        'A jogszabály által előírt bizonylatokat a törvényes ideig őrizzük. A szolgáltatók biztonsági másolataiból az adatok kis késéssel tűnnek el.',
      ] },
      { title: 'Ki láthatja még?', text: ['A foglalásodat csak a stúdió látja. Ezek a szolgáltatók a megbízásunkból tárolják vagy továbbítják az adatokat:'], list: [
        'Supabase: adatbázis és fotók. Az adatokat Írországban, az EU-ban tárolja; ha az EU-n kívülről kell hozzáférnie, az EU általános szerződési feltételei védik.',
        'Vercel (USA): a weboldal tárhelye. Műszaki adatokat kap, például az IP-címedet. A továbbítás alapja az EU–USA adatvédelmi keretrendszer.',
        'Resend (USA): a foglalással kapcsolatos e-mailek küldése. A továbbítás alapja az EU általános szerződési feltételei és az EU–USA adatvédelmi keretrendszer.',
      ] },
      { title: 'WhatsApp és Instagram', text: ['Ha ezeken írsz nekünk, az üzenetedet a Meta is kezeli a saját szabályai szerint. Ha ezt nem szeretnéd, írj e-mailt vagy telefonálj.'] },
      { title: 'Sütik', text: ['Nem használunk követő, statisztikai vagy hirdetési sütiket, ezért nem kérünk hozzájárulást sem. Egyetlen süti van: ha nyelvet váltasz, egy évig megjegyzi a választásodat. Ezt a böngésződben bármikor törölheted.'] },
      { title: 'Gyerekek', text: ['Gyereknek a szülő vagy a törvényes képviselő foglaljon a saját nevével és elérhetőségével. A gyerekről ne adj meg a szükségesnél több adatot, és ne tölts fel róla fényképet.'] },
      { title: 'A jogaid', text: ['Bármikor, ingyen kérheted, hogy:'], list: [
        'megmutassuk, milyen adataidat kezeljük, és másolatot adjunk róluk,', 'kijavítsuk a hibás adatokat,', 'töröljük az adataidat, vagy korlátozzuk a kezelésüket,',
        'gépileg olvasható formában megkapd az adataidat,', 'ne kezeljük tovább azokat az adatokat, amelyeknél a jogos érdekünkre hivatkozunk (tiltakozás).',
      ] },
      { title: 'Hogyan kérheted?', text: ['Írj a fenti elérhetőségre. Legkésőbb egy hónapon belül válaszolunk. Lehet, hogy kérünk valamit, például a foglalási kódodat, hogy biztosan neked adjuk ki az adatokat. Nem hozunk rólad automatizált döntést, és nem készítünk profilt.'] },
      { title: 'Panasz', text: ['Ha úgy érzed, nem jól kezeljük az adataidat, kérjük, először szólj nekünk. Panaszt tehetsz a Nemzeti Adatvédelmi és Információszabadság Hatóságnál (1055 Budapest, Falk Miksa utca 9–11.; postacím: 1363 Budapest, Pf. 9.; +36 1 391 1400; naih.hu), vagy a lakóhelyed szerinti EU-s hatóságnál, és bírósághoz is fordulhatsz.'] },
    ],
  };
  return {
    updated: `Last updated: ${UPDATED.en}`,
    intro: 'We ask only for what your appointment needs. We don’t sell your details, send ads or follow you around the internet.',
    sections: [
      { title: 'Who runs this site and looks after your details?', list: contact(['Address', 'Email', 'Phone', 'Tax or registration number']), text: ['Contact us here with any question or request about your details.', `The website is hosted by ${HOST}.`] },
      { title: 'What we use, and why', list: [
        'Your name, phone number, email address and booking details: to hold your appointment, send a confirmation and a reminder, and reach you if something changes. Legal basis: preparing and carrying out the agreement you ask for (GDPR article 6(1)(b)).',
        'A note and an inspiration photo, if you add them: to prepare for your style. These are optional. Legal basis: the same agreement.',
        'Past bookings: so you don’t have to explain everything again, and to settle questions afterwards. Legal basis: our legitimate interest (article 6(1)(f)), which you can object to.',
        'Technical details such as your IP address when you visit: our hosting providers log these to keep the site working and safe. Legal basis: our legitimate interest.',
        'Invoice or tax details, where the law requires them. Legal basis: legal obligation (article 6(1)(c)).',
      ], text: ['We can’t give you an appointment without a name and a phone number, and booking online also needs an email address. If you book by phone or message, we get your details from you and enter them in the calendar ourselves.'] },
      { title: 'Health information', text: ['Please don’t write health information, such as allergies or skin problems, in your booking. Telling us in person when you arrive is enough; we don’t record it.'] },
      { title: 'How long we keep it', list: [
        `Your name, contact details and note are deleted automatically ${c.months} months after the appointment. What stays (style, price and date) no longer shows who you are.`,
        'Your inspiration photo is deleted 30 days after the appointment.',
        'Our email provider keeps copies of sent emails for 30 days. Notifications in the studio’s own inbox are deleted by hand, at the latest together with the booking details.',
        'Receipts and other records are kept for as long as the law requires. Providers’ backup copies disappear a little later.',
      ] },
      { title: 'Who else can see it', text: ['Only the studio sees your booking. These providers store or pass on the data for us:'], list: [
        'Supabase: database and photos. The data is stored in Ireland, in the EU. If it has to be reached from outside the EU, the EU’s standard contractual clauses protect it.',
        'Vercel (USA): hosts the website. It receives technical details such as your IP address. Transfers rely on the EU–US Data Privacy Framework.',
        'Resend (USA): sends the emails about your booking. Transfers rely on the EU’s standard contractual clauses and the EU–US Data Privacy Framework.',
      ] },
      { title: 'WhatsApp and Instagram', text: ['If you write to us there, Meta also handles your message under its own rules. If you’d rather avoid that, email or call us.'] },
      { title: 'Cookies', text: ['We use no tracking, statistics or advertising cookies, so we don’t ask for consent. There is one cookie: if you switch language, it remembers your choice for a year. You can delete it in your browser at any time.'] },
      { title: 'Children', text: ['A parent or guardian should book for a child, using their own name and contact details. Please don’t give more details about the child than needed, or upload a photo of them.'] },
      { title: 'Your rights', text: ['At any time, free of charge, you can ask us to:'], list: [
        'show you which of your details we have, and give you a copy,', 'correct anything that is wrong,', 'delete your details or limit how we use them,',
        'give you your details in a form a computer can read,', 'stop using details we keep for our legitimate interest (objection).',
      ] },
      { title: 'How to ask', text: ['Write to us using the contact details above. We answer within one month at the latest. We may ask for something, such as your booking reference, to be sure we give the details to the right person. We make no automated decisions about you and build no profile.'] },
      { title: 'Complaints', text: ['If you think we handle your details badly, please tell us first. You can complain to the Hungarian data protection authority, NAIH (1055 Budapest, Falk Miksa utca 9–11; post: 1363 Budapest, Pf. 9; +36 1 391 1400; naih.hu), or to the authority where you live in the EU, and you can also go to court.'] },
    ],
  };
}

const digits = (s: string) => s.replace(/\D/g, '').slice(-8);

/** Bookings that belong together because they share an email address, else a phone number. Without either, a booking stands alone, since two people can share a name. */
export function people(bookings: Booking[], query: string) {
  const q = query.trim().toLowerCase(), n = digits(query);
  if (q.length < 3) return [];
  const groups = new Map<string, Booking[]>();
  for (const b of bookings.filter((x) => !x.erasedAt)) {
    const key = b.client.email.trim().toLowerCase() || digits(b.client.phone) || b.id;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups.values()].filter((list) => list.some(({ client: c, ref }) =>
    `${c.name} ${c.email} ${ref}`.toLowerCase().includes(q) || (n.length >= 5 && digits(c.phone).includes(n))));
}

/** Everything stored about one person, for them. */
export const personalData = (s: Settings, list: Booking[]) => JSON.stringify({
  from: s.name, bookings: list.map((b) => ({
    reference: b.ref, name: b.client.name, phone: b.client.phone, email: b.client.email, date: b.date, start: `${Math.floor(b.start / 60)}:${String(b.start % 60).padStart(2, '0')}`, minutes: b.minutes,
    style: b.styleName, size: b.sizeName, length: b.lengthName, extras: b.addOnNames, color: b.color, price: b.price, deposit: b.deposit, currency: s.currency,
    status: b.status, notes: b.notes, language: b.lang, bookedAt: b.createdAt, photo: b.photo ? 'An inspiration photo is stored too and is sent separately.' : null,
  })),
}, null, 2);
