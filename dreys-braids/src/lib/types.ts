export type Pattern = 'box' | 'knotless' | 'cornrows' | 'fulani' | 'twists' | 'locs' | 'boho' | 'beads';
export type HairCode = '1B' | '2' | '4' | '30' | '27' | '350' | '99J' | '613';

/** Hungarian versions of the owner's own text. Anything left blank shows in English. */
type Hu<K extends string> = { hu?: { [P in K]?: string } };

/** A choice that adds to the style's starting price and time. */
export type Option = { id: string; name: string; price: number; minutes: number } & Hu<'name'>;

export type Category = { id: string; slug: string; name: string; blurb: string } & Hu<'name' | 'blurb'>;

export type Style = {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  summary: string;
  description: string;
  basePrice: number;
  baseMinutes: number;
  sizes: Option[];
  lengths: Option[];
  addOnIds: string[];
  hairIncluded: boolean;
  /** What to buy when hair isn't included, e.g. "5 to 6 packs of pre-stretched hair". */
  hairNote?: string;
  /** How the client should arrive. */
  prep: string;
  /** First photo is the cover. A new one is a data URL until the style is saved. */
  photos: string[];
  /** Illustration shown until real photos are uploaded. */
  pattern: Pattern;
  tone: HairCode;
  live: boolean;
  featured: boolean;
  position?: number;
} & Hu<'name' | 'summary' | 'description' | 'prep' | 'hairNote'>;

/** Minutes from midnight, in the studio's own time zone. */
export type Window = { start: number; end: number };

/** Dates are plain `YYYY-MM-DD` strings in the studio's time zone. */
export type DateOverride = { date: string; windows: Window[]; note: string };

export type Availability = {
  /** Index 0 is Sunday. An empty list means closed. */
  weekly: Window[][];
  overrides: DateOverride[];
  /** Minutes between two possible start times. */
  step: number;
  /** Clean-up time kept free between two appointments. */
  buffer: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  maxPerDay: number;
};

export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export type Client = { name: string; phone: string; email: string };

/** Names and prices are copied at booking time so later catalog edits don't rewrite history. */
export type Booking = {
  id: string;
  ref: string;
  styleId: string;
  styleName: string;
  sizeName: string;
  lengthName: string;
  addOnNames: string[];
  color: HairCode;
  price: number;
  deposit: number;
  minutes: number;
  date: string;
  start: number;
  client: Client;
  notes: string;
  /** File name of the client's inspiration photo; only the owner can open it. */
  photo: string | null;
  status: BookingStatus;
  createdAt: string;
  /** When the client's details were deleted. */
  erasedAt?: string;
  /** The language the client booked in, for messages to them. */
  lang?: 'en' | 'hu';
  hu?: { styleName: string; sizeName: string; lengthName: string; addOnNames: string[] };
  /** Sent to the client only while the booking is confirmed. */
  address?: string;
};

/** The part of a booking the calendar needs. */
export type Taken = Pick<Booking, 'id' | 'date' | 'start' | 'minutes' | 'status'>;

export type Settings = {
  name: string;
  tagline: string;
  about: string;
  phone: string;
  email: string;
  instagram: string;
  /** With country code; turns on the "send a photo" links. */
  whatsapp: string;
  /** Shown publicly. */
  area: string;
  /** Shared only once a booking is confirmed. */
  address: string;
  currency: string;
  timeZone: string;
  depositType: 'percent' | 'fixed' | 'none';
  depositValue: number;
  depositNote: string;
  autoConfirm: boolean;
  cancelNoticeHours: number;
  /** The owner's own wording for search results; blank means automatic. `google` is the Search Console code. */
  seo?: { title?: string; text?: string; google?: string; hu?: { title?: string; text?: string } };
  /** Shown in the public privacy notice. `address` here is public, unlike the studio address above. */
  privacy?: { name?: string; taxId?: string; address?: string; email?: string; keepMonths?: number };
  policies: ({ title: string; body: string } & Hu<'title' | 'body'>)[];
} & Hu<'tagline' | 'about' | 'depositNote'>;

export type Selection = { sizeId: string; lengthId: string; addOnIds: string[]; color: HairCode };
