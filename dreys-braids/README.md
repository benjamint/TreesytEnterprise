# Drey's Braids

A style catalog and booking site for one braider, plus the studio where she runs it. Self-contained: it shares nothing with the rest of this repository and can be moved to its own.

Next.js, TypeScript, Tailwind, Supabase. Visitors book without an account; `/studio` needs the owner's login.

```bash
npm install
npm run dev      # http://localhost:3000, studio at /studio
npm run test     # booking engine; add TEST_DATABASE_URL (an empty throwaway Postgres) to test the database too
npm run lint && npm run build
```

Set up for Hungary: forint, Budapest time, 24-hour clock, weeks from Monday. Currency and time zone are in Settings.

On Vercel, set the project's root directory to `dreys-braids`.

| Path | What |
|---|---|
| `src/lib/engine.ts` | Prices, durations and free start times. Pure functions, tested. |
| `supabase/migrations` | Tables, access rules and the functions visitors may call. The database works out prices, deposits and free times itself, one booking at a time, so double booking is impossible. |
| `src/lib/seo.ts` | Titles, descriptions and business details for search engines. The studio's Google page previews them with the same functions. `sitemap.xml` and `robots.txt` are made from the live styles. |
| `src/lib/api.ts` | Everything a visitor can read or do. |
| `src/lib/store.tsx` | What the screens read, refreshed once a minute. |
| `src/lib/studio-store.tsx` | The owner's login, data and changes. |
| `src/lib/i18n.ts` | Interface text in English and Hungarian. The owner's own text carries a `hu` version, edited in the studio; blanks fall back to English. |
| `src/proxy.ts` | English at `/…`, Hungarian at `/hu/…`; Hungarian browsers start in Hungarian. |
| `src/lib/seed.ts` | The sample menu the database started with. `supabase/seed.sql` is written from it. |
| `src/components/braid-art.tsx` | Illustrations drawn in code, shown until a style has photos. |

## Supabase

- Project `nhavjanihlojmdhtgasr`. To use another, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_KEY` (the publishable key), then run the migration and `seed.sql`.
- The owner is whoever is listed in `private.owners`. Add the account under Authentication, then: `insert into private.owners select id from auth.users where email = '…';`
- Turn off "Allow new users to sign up", and set the Site URL to the live address so password emails link to `/studio`.
- **Emails** wait in `private.emails` and are sent within about a minute by `supabase/functions/emails`, through Resend. Set `RESEND_API_KEY` under Edge Functions, Secrets. Optional: `EMAIL_FROM` (default `bookings@dreysbraids.com`) and `SITE_URL`. What failed, and why, is in the `error` column. Unsent emails are dropped after 24 hours.
- Password emails are sent by Supabase itself: point Authentication, SMTP at Resend too.
- Clients open their booking by its reference. The studio's address is sent only while a booking is confirmed. Inspiration photos are private to the owner.
- Still to come: online deposits and text messages.

## Sample photos

`public/photos` holds stock photos from Pexels, hosted here and cropped. They are free for commercial use, but must not suggest the people shown are clients or endorse the studio, so each style page labels them as examples. Uploading a studio photo and removing the sample replaces them.

| File | Source |
| --- | --- |
| `classic-knotless.jpg` | https://www.pexels.com/photo/7624816/ |
| `classic-knotless-2.jpg` | https://www.pexels.com/photo/3482712/ |
| `boho-knotless.jpg` | https://www.pexels.com/photo/28383173/ |
| `knotless-bob.jpg` | https://www.pexels.com/photo/4625067/ |
| `classic-box-braids.jpg` | https://www.pexels.com/photo/6521336/ |
| `jumbo-box-braids.jpg` | https://www.pexels.com/photo/3886347/ |
| `straight-back-cornrows.jpg` | https://www.pexels.com/photo/8846209/ |
| `stitch-braids.jpg` | https://www.pexels.com/photo/19743914/ |
| `fulani-braids.jpg` | https://www.pexels.com/photo/37489451/ |
| `fulani-braids-2.jpg` | https://www.pexels.com/photo/37489452/ |
| `passion-twists.jpg` | https://www.pexels.com/photo/12596079/ |
| `senegalese-twists.jpg` | https://www.pexels.com/photo/10013272/ |
| `soft-locs.jpg` | https://www.pexels.com/photo/3228834/ |
| `kids-beaded-braids.jpg` | https://www.pexels.com/photo/4671331/ |
| `home-hero.jpg` | https://www.pexels.com/photo/4800579/ |
| `home-how.jpg` | https://www.pexels.com/photo/12275480/ |
