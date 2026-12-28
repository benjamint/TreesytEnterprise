import type { Availability, Booking, Category, HairCode, Option, Settings, Style, Taken } from './types';

/** Both are public by design: what they allow is decided by the rules in supabase/migrations. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://nhavjanihlojmdhtgasr.supabase.co';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_VN2H4YIZ1_46_WCHxrF26g_5KXAR32D';

export type Catalog = { settings: Settings; availability: Availability; categories: Category[]; addOns: Option[]; styles: Style[] };
/** `taken`: someone else has the time. `too_late`: inside the notice period, or already cancelled. */
export type Problem = 'taken' | 'too_late' | 'failed';
export class ApiError extends Error { constructor(public problem: Problem) { super(problem); } }

type Row = Record<string, unknown>;
/** Database rows use snake_case and null; the app uses camelCase and leaves blanks out. */
export const fromRow = <T>(row: Row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null).map(([k, v]) => [k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()), v])) as T;
export const toRow = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v ?? null]));

const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };

async function call<T>(name: string, body?: object, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { headers, signal: AbortSignal.timeout(15_000), ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), ...init });
  } catch { throw new ApiError('failed'); }
  if (res.ok) return res.json() as Promise<T>;
  const { message } = await res.json().catch(() => ({ message: '' })) as { message: string };
  throw new ApiError(message === 'taken' || message === 'too_late' ? message : 'failed');
}

/** Everything a visitor may see. On the server, pass `next` to share one copy between visitors for a minute. */
export async function fetchCatalog(init?: RequestInit & { next?: { revalidate: number } }): Promise<Catalog> {
  const c = await call<{ settings: Settings; availability: Availability; categories: Row[]; addOns: Row[]; styles: Row[] }>('catalog', undefined, init);
  return { settings: { ...c.settings, address: '' }, availability: c.availability, categories: c.categories.map(fromRow<Category>), addOns: c.addOns.map(fromRow<Option>), styles: c.styles.map(fromRow<Style>) };
}

export const fetchTaken = async (): Promise<Taken[]> => (await call<Omit<Taken, 'status'>[]>('busy_times', undefined, { cache: 'no-store' })).map((t) => ({ ...t, status: 'confirmed' }));

export type Request = {
  slug: string; sizeId: string; lengthId: string; addOnIds: string[]; color: HairCode; date: string; start: number;
  client: Booking['client']; notes: string; photo: string | null; lang: 'en' | 'hu';
};

/** The price, length and deposit are worked out by the database, never sent from here. */
export async function createBooking(r: Request): Promise<Booking> {
  let photo: string | null = null;
  if (r.photo) {
    photo = `${crypto.randomUUID()}.jpg`;
    try {
      const file = await (await fetch(r.photo)).blob();
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/inspiration/${photo}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'image/jpeg' }, body: file, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error();
    } catch { throw new ApiError('failed'); }
  }
  return call('create_booking', {
    style_slug: r.slug, size_id: r.sizeId, length_id: r.lengthId, add_on_ids: r.addOnIds, color: r.color, on_date: r.date, start_at: r.start,
    client_name: r.client.name, client_phone: r.client.phone, client_email: r.client.email, notes: r.notes, photo, lang: r.lang,
  });
}
export const getBooking = (ref: string) => call<Booking | null>('get_booking', { booking_ref: ref });
export const cancelBooking = (ref: string) => call<Booking>('cancel_booking', { booking_ref: ref });
export const rescheduleBooking = (ref: string, date: string, start: number) => call<Booking>('reschedule_booking', { booking_ref: ref, on_date: date, start_at: start });
