# Record of processing

The short record GDPR article 30 asks for. Who is responsible is set in the studio, under Settings, Privacy, and shown at `/privacy`.

| What | Why | Whose data | Kept | Where |
| --- | --- | --- | --- | --- |
| Name, phone, email, note, booking details | Appointments (art. 6(1)(b)); history (art. 6(1)(f)) | Clients | 12 months after the appointment, or as set in the studio; then the person is removed | Supabase, Ireland |
| Inspiration photo | Preparing the style (art. 6(1)(b)) | Clients | 30 days after the appointment | Supabase, Ireland |
| Emails about bookings | Confirmations and reminders (art. 6(1)(b)) | Clients | 30 days in the database and at the email provider; the studio inbox is cleared by hand | Supabase; Resend, USA |
| IP address and technical logs | Running a safe website (art. 6(1)(f)) | Visitors | Set by the provider | Vercel, USA; Supabase |

**Protection:** encrypted connections, one owner account with sign-ups off, tables closed to everyone else, private photo storage, nightly deletion.

**How deletion works:** `private.nightly()` runs at 02:41 UTC. It removes people from old bookings and lists photos no booking uses, which the `cleanup` function deletes from storage. The periods are in `supabase/migrations/20261228170000_privacy.sql` and must match the notice in `src/lib/privacy.ts`.

**If data leaks:** change the studio password, write down what happened, and report it to NAIH (naih.hu) within 72 hours unless it is unlikely to harm anyone. Tell the clients too if the risk to them is high.
