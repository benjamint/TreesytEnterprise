# Drey's Braids

A style catalog and booking site for one braider, plus the studio where she runs it. Self-contained: it shares nothing with the rest of this repository and can be moved to its own.

Next.js, TypeScript, Tailwind. **Front end only for now:** all data, including bookings, lives in the visitor's own browser, and `/studio` has no login. Don't take real bookings until Supabase is connected.

```bash
npm install
npm run dev      # http://localhost:3000, studio at /studio
npm run test     # booking engine
npm run lint && npm run build
```

Set up for Hungary: forint, Budapest time, 24-hour clock, weeks from Monday. Currency and time zone are in Settings.

On Vercel, set the project's root directory to `dreys-braids`.

| Path | What |
|---|---|
| `src/lib/engine.ts` | Prices, durations and free start times. Pure functions, tested. |
| `src/lib/store.ts` | The only place data is read or written. Each action becomes a Supabase call. |
| `src/lib/i18n.ts` | Interface text in English and Hungarian. The owner's own text carries a `hu` version, edited in the studio; blanks fall back to English. |
| `src/proxy.ts` | English at `/…`, Hungarian at `/hu/…`; Hungarian browsers start in Hungarian. |
| `src/lib/seed.ts` | Sample menu, hours and policies. Prices are placeholders. |
| `src/components/braid-art.tsx` | Illustrations drawn in code, shown until a style has photos. |

## For the back end

- Bookings must be created on the server, re-pricing from the catalog and checking the slot there. An exclusion constraint should make double booking impossible; `addBooking` only guards one browser.
- Row-level security: the public reads live styles, settings (without the address) and free times, never other clients' bookings. Clients open their own booking by its reference.
- Reminders should go out in `booking.lang`, the language the client booked in.
- Still to come: studio login, photo storage, deposits, email or text reminders, and link previews for new styles (they read the sample catalog today).
