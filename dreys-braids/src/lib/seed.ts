import type { Availability, Booking, Category, Option, Settings, Style } from './types';
import { addDays, depositFor, quote, windowsFor, type Now } from './engine';

/** Sample catalog. Every price and time here is a placeholder to be edited in the studio. */

export const seedCategories: Category[] = [
  { id: 'knotless', slug: 'knotless', name: 'Knotless', blurb: 'Feed-in roots that lie flat and feel light.', hu: { name: 'Knotless', blurb: 'Csomó nélküli tövek, amelyek laposak és könnyűek.' } },
  { id: 'box', slug: 'box-braids', name: 'Box braids', blurb: 'Crisp parts and a classic anchored root.', hu: { name: 'Box braids', blurb: 'Pontos választékok, klasszikus tőrögzítés.' } },
  { id: 'cornrows', slug: 'cornrows', name: 'Cornrows & Fulani', blurb: 'Braided to the scalp, straight back or patterned.', hu: { name: 'Cornrows és Fulani', blurb: 'Fejbőrhöz font sorok, egyenesen vagy mintásan.' } },
  { id: 'twists', slug: 'twists', name: 'Twists', blurb: 'Two-strand styles, soft and full.', hu: { name: 'Twist', blurb: 'Két tincsből sodort, puha és dús frizurák.' } },
  { id: 'locs', slug: 'locs', name: 'Locs', blurb: 'Faux and soft locs, no commitment.', hu: { name: 'Locs', blurb: 'Faux és soft locs, elköteleződés nélkül.' } },
  { id: 'kids', slug: 'kids', name: 'Kids', blurb: 'Gentle, quicker styles for ages 4 to 12.', hu: { name: 'Gyerekeknek', blurb: 'Kíméletes, gyorsabb frizurák 4 és 12 év között.' } },
];

const h = (n: number) => Math.round(n * 60);
const HU: Record<string, string> = {
  Large: 'Nagy', Medium: 'Közepes', Small: 'Kicsi', Jumbo: 'Jumbo', Shoulder: 'Vállig érő', 'Mid-back': 'Hát közepéig érő', Waist: 'Derékig érő', Hip: 'Csípőig érő', Chin: 'Állig érő', Neck: 'Nyakig érő',
  '6 rows': '6 sor', '8 rows': '8 sor', '10+ rows': '10 vagy több sor',
  'Take-down of old style': 'Régi frizura kibontása', 'Wash & blow-dry': 'Mosás és szárítás', 'Curled ends': 'Göndörített végek', Beads: 'Gyöngyök', 'Cuffs & string': 'Hajgyűrűk és zsinór',
};
const opt = (id: string, name: string, price = 0, minutes = 0): Option => ({ id, name, price, minutes, hu: { name: HU[name] } });

const sizes = (m = 1) => [
  opt('large', 'Large'), opt('medium', 'Medium', 9000 * m, h(0.5)), opt('small', 'Small', 21000 * m, h(1.5)),
];
const lengths = (m = 1) => [
  opt('shoulder', 'Shoulder'), opt('mid-back', 'Mid-back', 6000 * m, h(0.5)), opt('waist', 'Waist', 12000 * m, h(1)), opt('hip', 'Hip', 21000 * m, h(1.5)),
];

export const seedAddOns: Option[] = [
  opt('takedown', 'Take-down of old style', 12000, 60),
  opt('wash', 'Wash & blow-dry', 9000, 45),
  opt('curls', 'Curled ends', 6000, 30),
  opt('beads', 'Beads', 4500, 15),
  opt('cuffs', 'Cuffs & string', 3000, 15),
];

const PREP = 'Come with hair washed, fully dry, detangled and free of heavy oils. If you need a wash or take-down, add it to your booking so the time is set aside.';

const PREP_HU = 'Mosott, teljesen száraz, kifésült és nehéz olajoktól mentes hajjal gyere. Ha mosásra vagy a régi frizura kibontására van szükséged, add hozzá a foglaláshoz, hogy legyen rá idő.';

/** Stock photos (Pexels) until the studio's own are uploaded; sources are listed in the README. */
export const SAMPLE_PHOTOS = '/photos/';
const TWO = ['classic-knotless', 'fulani-braids'];
const samplePhotos = (slug: string) => [slug, ...(TWO.includes(slug) ? [`${slug}-2`] : [])].map((n) => `${SAMPLE_PHOTOS}${n}.jpg`);

const style = (s: Pick<Style, 'name' | 'slug' | 'categoryId' | 'summary' | 'description' | 'basePrice' | 'baseMinutes' | 'pattern' | 'tone'> & Partial<Style>): Style => ({
  id: s.slug, sizes: sizes(), lengths: lengths(), addOnIds: ['takedown', 'wash', 'curls', 'beads', 'cuffs'],
  hairIncluded: true, prep: PREP, photos: samplePhotos(s.slug), live: true, featured: false, ...s,
});

export const seedStyles: Style[] = [
  style({ name: 'Classic knotless', slug: 'classic-knotless', categoryId: 'knotless', basePrice: 48000, baseMinutes: h(4), pattern: 'knotless', tone: '1B', featured: true,
    summary: 'Flat, light roots with no knot at the base.',
    description: 'Each braid starts with your own hair and extension hair is fed in gradually, so the root sits flat and moves naturally from day one.',
    hu: { name: 'Klasszikus knotless', summary: 'Lapos, könnyű tövek csomó nélkül.', description: 'Minden fonat a saját hajaddal indul, a póthaj fokozatosan kerül bele, így a tő lapos marad, és az első naptól természetesen mozog.', prep: PREP_HU } }),
  style({ name: 'Boho knotless', slug: 'boho-knotless', categoryId: 'knotless', basePrice: 60000, baseMinutes: h(4.5), pattern: 'boho', tone: '30', featured: true,
    summary: 'Knotless braids with loose curls left out along the length.',
    description: 'Knotless roots with curly pieces released through every braid. The curls need a little mousse and gentle separating to stay fresh.',
    hu: { name: 'Boho knotless', summary: 'Knotless fonatok, végig szabadon hagyott göndör tincsekkel.', description: 'Knotless tövek, minden fonatból göndör tincsek szabadulnak ki. A göndör részeknek egy kevés hab és óvatos szétválasztás kell, hogy szépek maradjanak.', prep: PREP_HU } }),
  style({ name: 'Knotless bob', slug: 'knotless-bob', categoryId: 'knotless', basePrice: 42000, baseMinutes: h(3), pattern: 'knotless', tone: '99J',
    lengths: [opt('chin', 'Chin'), opt('shoulder', 'Shoulder', 4500, h(0.5))],
    summary: 'A swingy short cut with sealed or curled ends.',
    description: 'All the comfort of knotless in a short, light shape. Ends can be kept blunt or curled under.',
    hu: { name: 'Knotless bob', summary: 'Rövid, lendületes forma lezárt vagy göndörített végekkel.', description: 'A knotless minden kényelme rövid, könnyű formában. A végek lehetnek egyenesek vagy befelé göndörítettek.', prep: PREP_HU } }),
  style({ name: 'Classic box braids', slug: 'classic-box-braids', categoryId: 'box', basePrice: 39000, baseMinutes: h(3.5), pattern: 'box', tone: '4', featured: true,
    summary: 'Square parts, anchored roots, made to last.',
    description: 'The traditional method, with extension hair anchored at the root. Neat square parts and a sturdy hold.',
    hu: { name: 'Klasszikus box braids', summary: 'Négyzetes választék, rögzített tövek, tartós viselet.', description: 'A hagyományos technika, ahol a póthajat a tőnél rögzítjük. Rendezett, négyzetes választékok és erős tartás.', prep: PREP_HU } }),
  style({ name: 'Jumbo box braids', slug: 'jumbo-box-braids', categoryId: 'box', basePrice: 33000, baseMinutes: h(2), pattern: 'box', tone: '350', sizes: [opt('jumbo', 'Jumbo')],
    summary: 'Big, bold braids in a shorter sitting.',
    description: 'Fewer, thicker braids for a strong look without a full day in the chair.',
    hu: { name: 'Jumbo box braids', summary: 'Nagy, feltűnő fonatok rövidebb idő alatt.', description: 'Kevesebb és vastagabb fonat: erős megjelenés anélkül, hogy egész nap a székben ülnél.', prep: PREP_HU } }),
  style({ name: 'Straight-back cornrows', slug: 'straight-back-cornrows', categoryId: 'cornrows', basePrice: 18000, baseMinutes: h(1.5), pattern: 'cornrows', tone: '1B',
    sizes: [opt('6', '6 rows'), opt('8', '8 rows', 4500, h(0.5)), opt('10', '10+ rows', 9000, h(1))],
    summary: 'Clean rows from hairline to nape.',
    description: 'Feed-in cornrows braided straight back. Good on their own, for the gym, or under a wig.',
    hu: { name: 'Hátrafelé font cornrows', summary: 'Tiszta sorok a homloktól a tarkóig.', description: 'Egyenesen hátrafelé font, fokozatosan póthajjal dúsított sorok. Önmagában, edzéshez vagy paróka alá is jó.', prep: PREP_HU } }),
  style({ name: 'Fulani braids', slug: 'fulani-braids', categoryId: 'cornrows', basePrice: 51000, baseMinutes: h(4), pattern: 'fulani', tone: '27', featured: true,
    summary: 'Patterned cornrows in front, braids at the back.',
    description: 'A center braid with cornrows sweeping to each side, finished with individual braids. Beads and cuffs suit this one especially well.',
    hu: { name: 'Fulani fonatok', summary: 'Elöl mintás cornrows, hátul egyedi fonatok.', description: 'Középső fonat, két oldalra futó sorokkal és egyedi fonatokkal a végén. A gyöngyök és hajgyűrűk különösen jól állnak hozzá.', prep: PREP_HU } }),
  style({ name: 'Stitch braids', slug: 'stitch-braids', categoryId: 'cornrows', basePrice: 24000, baseMinutes: h(2), pattern: 'cornrows', tone: '99J',
    sizes: [opt('6', '6 rows'), opt('8', '8 rows', 6000, h(0.5)), opt('10', '10+ rows', 12000, h(1))],
    summary: 'Cornrows with sharp horizontal lines.',
    description: 'Each section is parted with fine, even lines that give the rows a stitched look.',
    hu: { name: 'Stitch fonatok', summary: 'Cornrows éles, vízszintes vonalakkal.', description: 'Minden részt finom, egyenletes vonalak választanak el, ettől a sorok öltésszerű mintát kapnak.', prep: PREP_HU } }),
  style({ name: 'Passion twists', slug: 'passion-twists', categoryId: 'twists', basePrice: 45000, baseMinutes: h(3.5), pattern: 'twists', tone: '30', featured: true,
    summary: 'Silky two-strand twists with a loose wave.',
    description: 'Water-wave hair twisted for a soft, slightly undone finish that gets better after a few days.',
    hu: { name: 'Passion twist', summary: 'Selymes, két tincsből sodort frizura laza hullámmal.', description: 'Hullámos póthajból sodorjuk, puha és kissé kócos hatású. Néhány nap után még szebb.', prep: PREP_HU } }),
  style({ name: 'Senegalese twists', slug: 'senegalese-twists', categoryId: 'twists', basePrice: 45000, baseMinutes: h(4), pattern: 'twists', tone: '2',
    summary: 'Smooth, rope-like twists with a polished finish.',
    description: 'Sleek twists sealed at the ends. Neat, long-lasting and easy to style up.',
    hu: { name: 'Szenegáli twist', summary: 'Sima, kötélszerű sodrás elegáns megjelenéssel.', description: 'Sima sodratok lezárt végekkel. Rendezett, tartós és könnyen feltűzhető.', prep: PREP_HU } }),
  style({ name: 'Soft locs', slug: 'soft-locs', categoryId: 'locs', basePrice: 54000, baseMinutes: h(4.5), pattern: 'locs', tone: '4', featured: true,
    summary: 'Lightweight faux locs with a natural bend.',
    description: 'Wrapped locs that are soft from the start, without the stiffness of traditional faux locs.',
    hu: { name: 'Soft locs', summary: 'Könnyű faux locs, természetes eséssel.', description: 'Tekert locs, amely az első naptól puha, a hagyományos faux locs merevsége nélkül.', prep: PREP_HU } }),
  style({ name: 'Kids beaded braids', slug: 'kids-beaded-braids', categoryId: 'kids', basePrice: 18000, baseMinutes: h(1.5), pattern: 'beads', tone: '1B',
    sizes: [opt('large', 'Large'), opt('medium', 'Medium', 4500, h(0.5))], lengths: [opt('short', 'Neck'), opt('shoulder', 'Shoulder', 3000, h(0.5))], addOnIds: ['takedown', 'wash', 'cuffs'],
    summary: 'Light braids finished with beads.',
    description: 'Sized for small heads, with breaks whenever they are needed. Tell us the bead colors in your booking notes.',
    hu: { name: 'Gyöngyös gyerekfonat', summary: 'Könnyű fonatok, gyöngyökkel a végükön.', description: 'Kisebb fejekre szabva, szünetekkel, amikor csak kell. A gyöngyök színét írd a megjegyzésbe.', prep: PREP_HU } }),
];

export const seedAvailability: Availability = {
  weekly: [[], [], [{ start: h(8), end: h(18) }], [{ start: h(8), end: h(18) }], [{ start: h(8), end: h(20) }], [{ start: h(8), end: h(20) }], [{ start: h(7), end: h(19) }]],
  overrides: [], step: 30, buffer: 30, minNoticeHours: 24, maxDaysAhead: 60, maxPerDay: 3,
};

export const seedSettings: Settings = {
  name: "Drey's Braids",
  tagline: 'Pick your braids. See the price. Take the chair.',
  about: 'A one-on-one braiding studio. Every appointment is with Drey, from the first part to the last braid.',
  phone: '', email: '', instagram: '', whatsapp: '', area: '', address: '',
  currency: 'HUF', timeZone: 'Europe/Budapest',
  depositType: 'percent', depositValue: 25,
  depositNote: 'Drey will send you payment details for the deposit when your request is accepted. It comes off your total.',
  hu: {
    tagline: 'Válassz fonatot. Lásd az árát. Foglald a helyed.',
    about: 'Fonóstúdió, ahol mindig egyszerre egy vendég van. Az első választéktól az utolsó fonatig Drey készíti a frizurád.',
    depositNote: 'Ha Drey elfogadta a kérésed, elküldi a foglaló fizetési adatait. Az összeget levonjuk a végösszegből.',
  },
  autoConfirm: false, cancelNoticeHours: 48,
  policies: [
    { title: 'Deposits', body: 'A deposit holds your appointment and is taken off the total. The balance is due when your style is finished.', hu: { title: 'Foglaló', body: 'Az időpontot foglaló biztosítja, amelyet levonunk a végösszegből. A fennmaradó részt a frizura elkészültekor kell fizetni.' } },
    { title: 'Changing or cancelling', body: 'Move or cancel online for free up to 48 hours before your appointment. After that the deposit is kept.', hu: { title: 'Módosítás és lemondás', body: 'Az időpont előtt 48 óráig online, díjmentesen áthelyezheted vagy lemondhatod a foglalást. Ezután a foglaló nem jár vissza.' } },
    { title: 'Running late', body: 'Please message if you are running late. After 20 minutes we may need to choose a simpler style or rebook you.', hu: { title: 'Késés', body: 'Ha késel, kérjük, írj. 20 perc után előfordulhat, hogy egyszerűbb frizurát vagy új időpontot kell választanunk.' } },
    { title: 'Guests', body: 'Space is limited, so please come alone unless the appointment is for a child.', hu: { title: 'Kísérők', body: 'Kevés a hely, ezért kérjük, egyedül gyere, kivéve, ha gyereknek foglaltál.' } },
  ],
};

/** Illustrative bookings so the studio isn't empty on first look; removable in one click. */
export function sampleBookings(now: Now): Booking[] {
  const people = ['Ama', 'Jordan', 'Nia', 'Simone', 'Tasha', 'Imani', 'Renee', 'Zuri', 'Kemi', 'Maya'];
  const plan: [number, string, Booking['status']][] = [
    [-9, 'soft-locs', 'completed'], [-6, 'stitch-braids', 'completed'], [-4, 'classic-knotless', 'completed'], [-2, 'fulani-braids', 'no_show'],
    [0, 'passion-twists', 'confirmed'], [1, 'classic-box-braids', 'confirmed'], [2, 'boho-knotless', 'pending'], [3, 'kids-beaded-braids', 'confirmed'],
    [6, 'jumbo-box-braids', 'pending'], [8, 'classic-knotless', 'confirmed'],
  ];
  const used = new Set<string>();
  return plan.map(([offset, slug, status], i) => {
    const s = seedStyles.find((x) => x.slug === slug)!;
    let date = addDays(now.date, offset);
    while (!windowsFor(date, seedAvailability).length || used.has(date)) date = addDays(date, offset < 0 ? -1 : 1);
    used.add(date);
    const q = quote(s, { sizeId: s.sizes[0].id, lengthId: s.lengths[1].id, addOnIds: [], color: s.tone }, seedAddOns);
    return {
      id: `sample-${i}`, ref: `SAMPLE${i}`, sample: true, styleId: s.id, styleName: s.name, sizeName: q.size.name, lengthName: q.length.name, addOnNames: [],
      color: s.tone, price: q.price, deposit: depositFor(q.price, seedSettings), minutes: q.minutes, date, start: windowsFor(date, seedAvailability)[0].start + 60,
      client: { name: `${people[i]} (sample)`, phone: '555 0100', email: 'sample@example.com' },
      notes: i === 6 ? 'First time getting boho. Can we keep the curls light at the front?' : '', photo: null, status, createdAt: new Date(0).toISOString(),
    };
  });
}
