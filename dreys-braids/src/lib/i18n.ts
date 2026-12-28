import * as f from './format';
import type { HairCode } from './types';

export const LANGS = ['en', 'hu'] as const;
export type Lang = (typeof LANGS)[number];

/** English lives at `/…`, Hungarian at `/hu/…`. */
export const localPath = (lang: Lang, path: string) => (lang === 'hu' ? `/hu${path === '/' ? '' : path}` : path);
export const stripLang = (path: string) => path.replace(/^\/(en|hu)(?=\/|$)/, '') || '/';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Interface text. Everything the owner writes herself carries its own `hu` version instead. */
const en = {
  meta: {
    home: 'hair braiding, prices and booking', bookOnline: 'Book online.', homeText: 'Browse braiding styles, see the full price and time, and book your appointment online.',
    styles: 'Styles and prices', book: 'Book', find: 'Find my booking', booking: 'Your booking', policies: 'Policies', privacy: 'Privacy notice',
  },
  common: { failed: "That didn't go through. Check your connection and try again.", offline: "We can't load this right now", retry: 'Try again', loading: 'Loading…', close: 'Close', from: (p: string) => `From ${p}`, styles: (n: number) => plural(n, 'style', 'styles'), remove: 'Remove' },
  nav: { main: 'Main', styles: 'Styles', policies: 'Policies', booking: 'My booking', book: 'Book', open: 'Open menu', close: 'Close menu', switchTo: 'Magyar', studio: 'Studio', hours: 'Hours', closed: 'Closed' },
  home: {
    browse: 'Browse styles', book: 'Book now', heroAlt: 'Long red braids seen from behind', howAlt: 'A braider parting and braiding hair by hand',
    categories: 'What are you getting done?', count: (n: number, p: string) => `${plural(n, 'style', 'styles')}, from ${p}`,
    looks: 'Styles', prev: 'Previous style', nextLook: 'Next style', bookThis: 'Book this style', example: 'Photos are examples of each style.',
    fit: 'How long can you sit?', fitText: 'Starting times, before extras.', allDay: 'All day', closing: 'The chair is open.', openingsNote: 'Next openings for a quick style. Longer styles may start on another day.',
    all: (n: number) => `See all ${n} styles`, how: 'Book without the DMs',
    steps: (auto: boolean) => [
      ['Build your style', 'Choose size, length, color and extras. The price and time update as you go.'],
      ['Pick a time that fits', 'You only see times with room for your whole appointment.'],
      ['Hold your chair', auto ? 'Your booking is confirmed right away, and you can move or cancel it online.' : 'Drey reviews your request and confirms it. You can move or cancel it online.'],
    ],
  },
  catalog: {
    title: 'Styles and prices', intro: 'Starting prices and times are shown. Open a style to choose size, length and extras.', category: 'Category', all: 'All', search: 'Search styles',
    maxTime: 'Longest time', anyTime: 'Any time', upToHours: (n: number) => `Up to ${n} hours`, maxPrice: 'Highest price', anyPrice: 'Any price', upTo: (p: string) => `Up to ${p}`,
    sort: 'Sort by', sorts: { featured: 'Recommended', price: 'Lowest price', time: 'Quickest' }, none: 'No styles match', noneText: 'Try a different word or a wider price or time.', clear: 'Clear filters',
    andUp: (d: string) => `${d} and up`, hairIn: 'hair included', hairOut: 'bring your own hair',
    photoTitle: 'Have a picture of the style you want?', photoText: "Send it over and we'll tell you which style, size and length to book.", photoCta: 'Send a photo', photoMessage: 'Hi! I have a picture of a style I want. Which one should I book?',
    art: (n: string) => `Illustration of ${n.toLowerCase()}`,
  },
  options: { size: 'Size', length: 'Length', color: 'Hair color', extras: 'Extras', base: 'Starting price' },
  detail: {
    example: 'Example photo of this style, not a client of the studio.', gone: "This style isn't available", goneText: 'It may have been renamed or taken off the menu.', share: 'Share this style', copied: 'Link copied', copyFailed: 'Could not copy the link. Copy it from the address bar.', photo: (n: number) => `Photo ${n}`,
    hairIn: 'Braiding hair is included in the price.', hairOut: 'Please bring your own braiding hair.', need: (h: string) => `You'll need ${h}.`,
    about: (d: string) => `About ${d}`, deposit: (p: string) => `${p} deposit`, choose: 'Choose a time', openings: 'Next openings for this length of appointment',
    noneOpen: 'Nothing open for an appointment this long right now. A shorter length or fewer extras may fit.', prep: 'How to come prepared', more: 'You might also like', ask: 'Ask about this style', askMessage: (n: string) => `Hi! I have a question about ${n}.`,
  },
  picker: {
    prev: 'Previous month', next: 'Next month', days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], unavailable: 'unavailable', groups: ['Morning', 'Afternoon', 'Evening'],
    none: (d: string) => `Nothing is open for a ${d} appointment right now. Try a shorter length or fewer extras.`,
    why: { closed: 'The studio is closed that day.', full: 'That day is fully booked for an appointment this long.', too_long: 'That day is too short for this appointment.', outside: 'That day is outside the booking window.', open: '' },
  },
  book: {
    which: 'Which style would you like?', gone: "That style isn't available any more. Here is what is on the menu.", empty: 'No styles yet', emptyText: 'Please check back soon.',
    stepsLabel: 'Booking steps', steps: ['Style', 'Time', 'Your details'], when: 'When suits you?', details: 'Your details', other: 'Choose a different style', continue: 'Continue', bookIt: 'Book appointment', request: 'Request appointment',
    lost: 'Your time is no longer free.', another: 'Choose another time', taken: 'That time was just taken. Please choose another.',
    name: 'Full name', phone: 'Phone', email: 'Email', notes: 'Anything Drey should know? (optional)', notesHint: 'Details about the look you want. Please keep allergies and other health matters for when we meet.', privacy: 'We use your details only for your appointment and delete them afterwards. Read our', photoHint: 'We delete it 30 days after your appointment.', photo: 'Inspiration photo (optional)', addPhoto: 'Add a photo', photoAlt: 'Your inspiration', photoFailed: 'That photo could not be opened. Try a JPG or PNG.',
    agree: 'I accept the studio policies', errName: 'Enter your name.', errPhone: 'Enter a phone number we can reach you on.', errEmail: 'Enter an email address, like name@example.com.', errAgree: 'Please read and accept the policies to continue.',
    summary: 'Your appointment', time: 'Time in the chair', whenLabel: 'When', total: 'Total', deposit: 'Deposit',
  },
  booking: {
    find: 'Find my booking', findText: 'Enter the reference from your confirmation to see, move or cancel your appointment.', ref: 'Booking reference', findCta: 'Find booking', missing: "We can't find that booking", missingText: 'Check the reference and try again.', again: 'Try another reference',
    cancelled: 'This booking is cancelled', sent: 'Request sent', waiting: 'Waiting for Drey to confirm', booked: "You're booked", yours: 'Your appointment', pendingText: 'Your time is held while Drey looks at your request.', confirmedText: 'Your chair is reserved. See you soon.',
    style: 'Style', options: 'Options', address: 'Address', reference: 'Reference', keep: 'Keep your reference. You need it to open this page again.', calendar: 'Add to calendar', move: 'Move', cancel: 'Cancel booking',
    late: (h: number) => `It is less than ${h} hours away, so please contact the studio directly to make a change.`, message: 'Message about this booking', messageText: (r: string) => `Hi! This is about my booking ${r}.`, rebook: 'Book something else',
    moveTitle: 'Move your appointment', moveTo: (d: string, t: string) => `Move to ${d}, ${t}`, moved: 'Appointment moved', cancelTitle: 'Cancel this booking?', cancelText: (s: string, d: string, t: string) => `${s}, ${d} at ${t}. Your time will be offered to someone else.`, cancelledToast: 'Booking cancelled', keepIt: 'Keep it', event: (s: string, n: string) => `${s} at ${n}`,
  },
  policies: { title: 'Before you book', cta: 'Browse styles' },
  status: { ...f.STATUS } as Record<keyof typeof f.STATUS, string>,
  weekdays: f.WEEKDAYS,
  hair: Object.fromEntries(f.HAIR_CODES.map((c) => [c, f.HAIR[c].name])) as Record<HairCode, string>,
};

const hu: typeof en = {
  meta: {
    home: 'hajfonás, árak és időpontfoglalás', bookOnline: 'Foglalj online.', homeText: 'Nézd meg a fonott frizurákat a teljes árral és időtartammal, és foglalj időpontot online.',
    styles: 'Frizurák és árak', book: 'Foglalás', find: 'Foglalásom keresése', booking: 'A foglalásod', policies: 'Szabályzat', privacy: 'Adatkezelési tájékoztató',
  },
  common: { failed: 'Ez most nem sikerült. Ellenőrizd az internetkapcsolatot, és próbáld újra.', offline: 'Ez most nem tölthető be', retry: 'Újra', loading: 'Betöltés…', close: 'Bezárás', from: (p) => `${p}-tól`, styles: (n) => `${n} frizura`, remove: 'Eltávolítás' },
  nav: { main: 'Főmenü', styles: 'Frizurák', policies: 'Szabályzat', booking: 'Foglalásom', book: 'Foglalás', open: 'Menü megnyitása', close: 'Menü bezárása', switchTo: 'English', studio: 'Stúdió', hours: 'Nyitvatartás', closed: 'Zárva' },
  home: {
    browse: 'Frizurák megtekintése', book: 'Időpontot foglalok', heroAlt: 'Hosszú, piros fonatok hátulról', howAlt: 'Fonás közben: kézzel választott és font tincsek',
    categories: 'Milyen frizurát szeretnél?', count: (n, p) => `${n} frizura, ${p}-tól`,
    looks: 'Frizurák', prev: 'Előző frizura', nextLook: 'Következő frizura', bookThis: 'Ezt foglalom', example: 'A fotók példák az egyes frizurákra.',
    fit: 'Mennyi időd van?', fitText: 'Kezdő időtartamok, extrák nélkül.', allDay: 'Egész nap', closing: 'Szabad a szék.', openingsNote: 'A következő szabad időpontok egy gyors frizurához. A hosszabbak más napra eshetnek.',
    all: (n) => `Mind a ${n} frizura`, how: 'Nem kell hosszan üzengetni',
    steps: (auto) => [
      ['Állítsd össze a frizurád', 'Válassz méretet, hosszt, színt és extrákat. Az ár és az idő közben frissül.'],
      ['Válassz időpontot', 'Csak olyan időpontokat látsz, amelyekbe a teljes frizura belefér.'],
      ['Tiéd a hely', auto ? 'A foglalásod azonnal visszaigazoljuk, és online módosíthatod vagy lemondhatod.' : 'Drey megnézi és visszaigazolja a kérésed. Online módosíthatod vagy lemondhatod.'],
    ],
  },
  catalog: {
    title: 'Frizurák és árak', intro: 'A kezdő árakat és időtartamokat látod. Nyiss meg egy frizurát a méret, a hossz és az extrák kiválasztásához.', category: 'Kategória', all: 'Mind', search: 'Frizura keresése',
    maxTime: 'Leghosszabb idő', anyTime: 'Bármennyi idő', upToHours: (n) => `Legfeljebb ${n} óra`, maxPrice: 'Legmagasabb ár', anyPrice: 'Bármilyen ár', upTo: (p) => `Legfeljebb ${p}`,
    sort: 'Rendezés', sorts: { featured: 'Ajánlott', price: 'Legolcsóbb elöl', time: 'Leggyorsabb elöl' }, none: 'Nincs ilyen frizura', noneText: 'Próbálj másik szót, vagy adj meg magasabb árat vagy hosszabb időt.', clear: 'Szűrők törlése',
    andUp: (d) => `legalább ${d}`, hairIn: 'póthajjal együtt', hairOut: 'hozott póthajjal',
    photoTitle: 'Van képed a frizuráról, amit szeretnél?', photoText: 'Küldd el, és megmondjuk, melyik frizurát, méretet és hosszt foglald.', photoCta: 'Fotó küldése', photoMessage: 'Szia! Van egy képem a frizuráról, amit szeretnék. Melyiket foglaljam?',
    art: (n) => `Illusztráció: ${n}`,
  },
  options: { size: 'Méret', length: 'Hossz', color: 'Hajszín', extras: 'Extrák', base: 'Kezdő ár' },
  detail: {
    example: 'Példafotó a frizuráról, nem a stúdió vendége.', gone: 'Ez a frizura nem elérhető', goneText: 'Lehet, hogy átneveztük vagy levettük a kínálatból.', share: 'Frizura megosztása', copied: 'Link másolva', copyFailed: 'Nem sikerült másolni. Másold ki a linket a címsorból.', photo: (n) => `${n}. fotó`,
    hairIn: 'Az ár tartalmazza a póthajat.', hairOut: 'Kérjük, hozz magaddal póthajat.', need: (h) => `Ennyire lesz szükséged: ${h}.`,
    about: (d) => `Körülbelül ${d}`, deposit: (p) => `${p} foglaló`, choose: 'Időpontot választok', openings: 'A következő szabad időpontok ehhez a frizurához',
    noneOpen: 'Ilyen hosszú időpont most nincs szabadon. Rövidebb hosszal vagy kevesebb extrával beleférhet.', prep: 'Hogyan készülj?', more: 'Ezek is tetszhetnek', ask: 'Kérdezz erről a frizuráról', askMessage: (n) => `Szia! Kérdésem lenne erről a frizuráról: ${n}.`,
  },
  picker: {
    prev: 'Előző hónap', next: 'Következő hónap', days: ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'], unavailable: 'nem foglalható', groups: ['Délelőtt', 'Délután', 'Este'],
    none: (d) => `Most nincs ilyen hosszú (${d}) szabad időpont. Próbáld rövidebb hosszal vagy kevesebb extrával.`,
    why: { closed: 'Aznap a stúdió zárva tart.', full: 'Aznap már nincs ilyen hosszú szabad időpont.', too_long: 'Aznap nem férne bele ez a frizura.', outside: 'Erre a napra most nem lehet foglalni.', open: '' },
  },
  book: {
    which: 'Melyik frizurát szeretnéd?', gone: 'Ez a frizura már nem elérhető. Ezek közül választhatsz.', empty: 'Még nincsenek frizurák', emptyText: 'Nézz vissza hamarosan.',
    stepsLabel: 'A foglalás lépései', steps: ['Frizura', 'Időpont', 'Adataid'], when: 'Mikor lenne jó?', details: 'Adataid', other: 'Másik frizurát választok', continue: 'Tovább', bookIt: 'Lefoglalom', request: 'Időpontot kérek',
    lost: 'Ez az időpont már nem szabad.', another: 'Másik időpont választása', taken: 'Ezt az időpontot épp most foglalták le. Válassz egy másikat.',
    name: 'Teljes név', phone: 'Telefonszám', email: 'E-mail-cím', notes: 'Mit érdemes tudnia Drey-nek? (nem kötelező)', notesHint: 'Részletek az elképzelt frizuráról. Az allergiát és más egészségügyi dolgokat kérjük, személyesen mondd el.', privacy: 'Az adataidat csak az időpontodhoz használjuk, utána töröljük. Részletek:', photoHint: 'Az időpont után 30 nappal töröljük.', photo: 'Inspirációs fotó (nem kötelező)', addPhoto: 'Fotó hozzáadása', photoAlt: 'Az inspirációd', photoFailed: 'Ezt a fotót nem sikerült megnyitni. Próbáld JPG vagy PNG formátumban.',
    agree: 'Elfogadom a stúdió szabályzatát', errName: 'Add meg a neved.', errPhone: 'Adj meg egy telefonszámot, amin elérünk.', errEmail: 'Adj meg egy e-mail-címet, például nev@example.com.', errAgree: 'A folytatáshoz olvasd el és fogadd el a szabályzatot.',
    summary: 'Az időpontod', time: 'Időtartam', whenLabel: 'Időpont', total: 'Összesen', deposit: 'Foglaló',
  },
  booking: {
    find: 'Foglalásom keresése', findText: 'Írd be a visszaigazoláson szereplő kódot, hogy megnézd, áthelyezd vagy lemondd az időpontod.', ref: 'Foglalási kód', findCta: 'Foglalás keresése', missing: 'Nem találjuk ezt a foglalást', missingText: 'Ellenőrizd a kódot, és próbáld újra.', again: 'Másik kód megadása',
    cancelled: 'Ezt a foglalást lemondták', sent: 'Elküldtük a kérésed', waiting: 'Drey visszaigazolására vár', booked: 'Megvan az időpontod', yours: 'Az időpontod', pendingText: 'Az időpontot fenntartjuk, amíg Drey megnézi a kérésed.', confirmedText: 'A helyed biztosítva van. Hamarosan találkozunk!',
    style: 'Frizura', options: 'Részletek', address: 'Cím', reference: 'Foglalási kód', keep: 'Őrizd meg a kódot, mert ezzel tudod újra megnyitni ezt az oldalt.', calendar: 'Naptárhoz adom', move: 'Áthelyezés', cancel: 'Lemondás',
    late: (h) => `Kevesebb mint ${h} óra van hátra, ezért a módosításhoz írj vagy telefonálj a stúdiónak.`, message: 'Üzenet a foglalásról', messageText: (r) => `Szia! A foglalásommal kapcsolatban írok, a kódja: ${r}.`, rebook: 'Másik frizurát foglalok',
    moveTitle: 'Időpont áthelyezése', moveTo: (d, t) => `Áthelyezés: ${d}, ${t}`, moved: 'Az időpontot áthelyeztük', cancelTitle: 'Lemondod ezt a foglalást?', cancelText: (s, d, t) => `${s}, ${d}, ${t}. Az időpontodat más foglalhatja le.`, cancelledToast: 'A foglalást lemondtad', keepIt: 'Megtartom', event: (s, n) => `${s} – ${n}`,
  },
  policies: { title: 'Mielőtt foglalsz', cta: 'Frizurák megtekintése' },
  status: { pending: 'Kérés', confirmed: 'Visszaigazolva', completed: 'Megtörtént', cancelled: 'Lemondva', no_show: 'Nem jelent meg' },
  weekdays: ['Vasárnap', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat'],
  hair: { '1B': 'Természetes fekete', '2': 'Sötétbarna', '4': 'Csokoládébarna', '30': 'Vörösesbarna', '350': 'Rézvörös', '27': 'Mézszőke', '613': 'Szőke', '99J': 'Bordó' },
};

export const dict = { en, hu };

/** Text the owner wrote, in the visitor's language; falls back to English while a translation is missing. */
export function own<K extends string>(item: { [P in K]?: string } & { hu?: { [P in K]?: string } }, key: K, lang: Lang): string {
  return (lang === 'hu' && item.hu?.[key]?.trim()) || item[key] || '';
}
