# Coverage checklist (PRD section 16)

Every line is a feature found in today's backend. Ticked as the prototype builds it.

**Legend:** `[x]` built · `[~]` foundation in place (engine, data or gating), screen comes in a later phase · `[ ]` not started.
Phase numbers in brackets say which phase delivers the full screen.

_Last updated: Trees & land team feedback._

Every Settings page (29, PRD A4) has Save (toast + audit entry with before/after), Cancel, Reset to template, a leave-without-saving guard, read-only mode without the edit permission, and "Where this is used" links. Operational pages show the settings in effect (approval route, next number, tolerances).

Prototype-only controls (persona sign-in, demo codes and emails, open mobile window, mobile previews, "view as", "next payout fails", reset demo data, page notes and page actions such as the agent's phone steps for Journey 2) live in the **Demo panel** (flask icon, bottom-right), not in the product UI.

## Foundations (Scope 1)

- [x] Company profile — Settings → Company profile: legal/trading name, registration and tax ID, contacts, countries, currency, languages, time zone, week start, fiscal year, company code, live money/date/number preview
- [x] Platform owner role (replaces org 21) — `platformOwner` role, sees every company, Platform console gated by `platform.*`
- [x] Company list — Platform → Companies: logo, countries, type, plan, modules, active agents, farmers, status, created; View / View as company / Suspend / Reactivate / Change plan; company detail with usage charts, plan limits, modules, admins, grants, audit
- [x] Onboarding wizard — 7 steps + review with AI draft; template (Vitara / blank / cocoa / cashew / shea / grains / coffee); creates company, settings, roles, admin invites; setup checklist on the new company's dashboard
- [x] Company edit — plan and status from the console; profile and branding (logo upload, colour, email/receipt/portal previews) in Settings
- [x] Deactivate / suspend — suspend and reactivate (members of a suspended company can't sign in), audited
- [x] Plan permission ceiling — Platform → Plans shows module bundles, limits and ceiling; enforced in every permission check; Change plan applies it immediately
- [x] Company switching (web + mobile) — web switcher, command palette, persona switcher; mobile Me → Switch company re-downloads that company's data
- [x] Company code / numbering prefix — `{orgCode}` / `{prefix}` tokens, per-company patterns
- [x] Public sign-up — account (strength meter) → verify email (6-digit code) → company basics (currency and language from country) → terms → setup checklist
- [x] Web sign-in — email + password with attempt counter and lockout, SSO (domain lookup → identity provider screen), 2-step code, remember this device, company picker
- [x] Token / session expiry — idle warning modal with countdown (company session length), sessions revocable; a revoked session signs its tab out
- [x] Agent phone + code login — `/m`: phone (country + number) → one-time code (company OTP length, shown in the Demo panel and a toast) → company pick when several → data download per module → 4-digit PIN; auto-lock after 5 minutes idle, unlock with the PIN
- [x] OTP by SMS / email — email verification, 2-step and agent phone sign-in codes (simulated, shown in the Demo panel)
- [x] Resend code — 2-step (with cooldown), email verification and agent phone sign-in
- [x] Forgot / reset password — email sent screen, reset link (expired / used / invalid states), new password with the company policy shown
- [x] Invite acceptance — separate page: name, password (company policy), terms; expired and used states
- [x] Change password — My account → Security
- [x] Sign out (this device / all) — My account → Sessions, works across tabs
- [x] Email verification — sign-up step 2
- [x] Users list / add / bulk invite / edit / remove — Settings → Users: invite, bulk CSV with validation preview, role change, deactivate/reactivate, remove, resend/revoke invite, unlock, last active
- [x] Roles CRUD per company — Settings → Roles: user counts, create (blank or copy), rename, mobile sign-in flag, delete when unused
- [x] Permission matrix — grouped by module with search, select all per module, plan ceiling greys out what the plan excludes; compare up to 4 roles (differences only)
- [x] Permission checks per company — `can(user, permission, orgId)`, route guards, `<PermissionGate>` with "View as" mode
- [x] Public role list removed — no public role endpoint exists in the prototype
- [x] Modules catalogue + toggles + enforcement — Settings → Plan & modules: toggles within the plan, dependency errors with one-click fixes; sidebar, routes, mobile tiles and dashboard follow instantly (all tabs)
- [x] Company-specific switches (orgs 96/97 cases as settings) — sub-feature switches per module (voice purchase, consolidated bags, direct payment, bulk pay, name lookup, group scoring, auto write-off…)
- [x] Business rules settings — Buying rules, Support & loans (live ledger example), Inventory rules (tolerance check), Field team, Data quality (test on sample), Biometrics, Security, Mobile app
- [x] Per-company sequences — numbering engine with company / year / month / client / agent / community scopes
- [x] Time zone / week start — all dates via `formatDate()` in the company time zone; week start per company
- [x] Languages + terminology — EN/FR via i18next; company terms (`{{term.agent}}` → "Délégué")
- [x] Currency formatting — `formatMoney()` with minor-unit table (GHS 2, XOF 0, …)
- [x] Countries catalogue — Platform → Global catalogues: countries, currencies, commodities, question types on/off, permission catalogue, providers per country
- [x] API versions / docs page — `/app/help/api` (linked from Settings → Integrations): v1 / v2 (beta) switch, endpoints grouped by area with method, path, scope, parameters, request body, curl example with the company's key prefix and sample JSON; webhook events with sample payloads
- [x] Removed unauthenticated debug routes — no backend; nothing to expose
- [x] NFC keys server-held — Settings → Biometrics & consent shows server-held card keys and rotation

## Places and people (Scope 2)

- [x] Location levels + explorer + zones — Settings → Locations (levels, tree editor, CSV import, zones); Locations explorer `/app/locations`: tree by levels, node detail with community / farmer / agent counts, zones, add / edit / move; boundary drawing is a "coming" stub
- [x] Agent multi-area assignment — agents hold many area nodes (agent detail → Areas & manager); explorer counts agents per node
- [x] Community profile (v1–v3 fields) — community profile form (Vitara v3) rendered on create / edit and in the drawer's Profile tab
- [x] Community code pattern — new communities get `{region}-{seq:3}` from Settings → Farmer ID & codes; issued once, never regenerated on edit
- [x] Leaders — communities and groups: name, role (company list), phone; add / edit / remove
- [x] Documents — type from the company list, upload with image / PDF preview, uploaded by / when
- [x] Groups in community sync (upsert) — groups added during mobile community profiling, and mobile group saves, upsert by name within the community; meeting / contribution records send the group score for review
- [x] Community list / detail / map / dashboard / edit — filters + saved views, column picker, CSV export, drawer (overview map, profile, leaders, documents, farmers, groups, purchases, activity), `/app/communities/map` with score-coloured pins, dashboard (profiled, average farmers, bought from, top 3s, over time)
- [x] Community score — Vitara model (profile 20 + purchases 35 + training 15 + trees 30) with breakdown and recalculate (replaces); training counts workshops held in the community this year (target 4), trees count planted, alive and average health from the tree register
- [x] Farmer profile (all fields) — Vitara v3 farmer form (incl. spouse show-if, children repeat group, ID type / number); edit creates a new version with a change history
- [x] Farmer ID pattern — `{community}-{initials}-{seq}` / `KI-{region}-{seq:5}` on registration; "Import existing IDs" keeps a supplied ID
- [x] Thumbprints — left / right status on the Identity tab; captured on the phone during registration (simulated reader) with photo, ID card, consent (audio / signature / tick with read-aloud) and NFC card
- [x] Consent audio / signature — Identity tab shows audio player (simulated), signature image or tick; record consent from the web
- [x] ID card and photo — status on the Identity tab, plus document upload
- [x] NFC card lifecycle — issue, replace, revoke (permission `farmers.manageNfc`)
- [x] Data-quality rules + review — `/app/data-quality`: queue (farmers, communities, groups) with rule, severity, agent, source, date; bulk assign to agent (mobile task), mark valid with reason, re-check; charts by rule, by agent, weekly trend; Vitara rules incl. disabled ewe / tertiary / tractor with notes
- [x] Farmer score — farmer model (consent, identity, purchases, group, no overdue loan) with breakdown and recalculate
- [x] Farmer list / detail / export / profiling report / dashboard — list with all PRD columns, saved views (Women farmers, No consent, Blocked by debt, Flagged), register with duplicate check (phone / ID number), drawer tabs, CSV export with column picker, profiling report by agent, dashboard (gender, age bands, education, income, real household / children averages, registrations, by agent)
- [x] Mobile communities, farmers and groups — `/m/communities` (list, profile with location, GPS, live profile form, leaders, groups, documents), `/m/farmers` (list, detail with loans and balance, purchases, fix task; edit as a new version, conflict-checked on sync), `/m/groups` (details, form, members, leaders, payment, records); all save offline
- [x] Shared farmers / communities — Settings → Data & privacy grants pick the communities to share (their farmers follow); the receiving company gets a read-only "Shared with us" tab on Communities and Farmers with a "Shared by …" chip, masked phones and its own attributes kept separately (seeded: Vitara shares two communities with Kakao Ivoire)
- [x] Farmer groups profile / members / leaders / documents / payment details — group type form, membership with roles, joined / left, add / remove; MoMo / bank / cash details
- [x] Group scorecard + manual review — uploading meeting or contribution records resets that manual score and sets Pending review; reviewer scores 1–4 / 1–18 with a note → Completed; recalculation replaces
- [x] VSLA savings — Savings tab on VSLA groups: fund, saved, out on loan; contributions, loans, repayments, share-out
- [x] Community import — wizard: template from the community form, map, match parent locations, validate, import (codes from the pattern), quality re-check, undo
- [x] Farmer import — Journey 15: template (CSV / Excel) from the farmer form, sample file, auto-map with aliases, transforms (leading 0, dd/mm/yyyy…), fuzzy community matching, inline fixes, warnings for likely duplicates, result report, error file, history, undo last import
- [x] Other imports — the wizard now imports all 11 types: communities, farmers, locations, groups, group members, leaders, past recoveries (credited to the farmer's loan), opening warehouse loads (bags in stock + movement), price lists, users (as invitations) and agents (invited); each with templates, column matching, validation, error file and undo
- [x] Mobile data-fix tasks — fix tasks appear on the agent's phone (home alert, Tasks, `/m/tasks/:id`); saving re-checks the record and resolves the flag on the web; offline fixes wait in the outbox until Sync

## Field agents (Scope 3)

- [x] Agent types — CEO / Conservation / Warehouse (Vitara), Délégué / Magasinier (Kakao Ivoire); Settings → Field team: name per language, code, visibility, required fields, budget eligibility, mobile tiles
- [x] Agent record — `/app/agents`: photo, name, type, phone, areas, managers, warehouse, wallet (network, number, verified name), cash held, week target %, score, flags, last sync, app version, status; column picker, CSV export; invite by SMS (country-checked phone, required fields per type) → Invited until the first phone sign-in; detail tabs Overview (KPIs, activity map), Areas & manager, Wallet (edit with name lookup, change log), Purchases & requests, Cash position, Plans & budgets, Scores, Commissions, Reports, Devices, GPS activity, Activity; "Open mobile app as this agent"
- [x] Managers / reporting lines — `/app/agents/reporting-lines`: company → supervisors → agents; drag (or Move…) to reassign, gated by `agents.reassign`
- [x] Visibility rules — per agent type (own records / their areas / everyone) applied to the phone's farmer and community lists
- [x] Multi-company agents — one person can be an agent in several companies (seeded: Wahab Kanton, Vitara CEO agent and Kakao Ivoire délégué); the phone asks which company after the code; agent detail shows "Also works for …"; reports and AI answers stay company-scoped
- [x] Agent reports + resolutions + consequences — `/app/agent-reports`: category (severity, consequence), reason, files, assignee, due date, Open → In progress → Resolved with comment and files; the agent answers on the phone; consequences enforced: flag chip on records, payouts blocked (budget, allowance and commission Pay skip or disable with the reason), new budgets blocked, extra approval step on budgets
- [x] GPS activity + geofences — `/app/field-activity`: purchases, profiling, support fulfilment, surveys, tree monitoring, mapping, workshops on one map with agent / type / date filters; day playback with timeline; radius geofence per community (default from settings); out-of-area flags and a report by agent
- [x] Activity catalogue — Vitara's 25 activities (18 measured from records, 7 entered by the supervisor), each with a metric definition (source, aggregate, filter, planned communities or anywhere); editable in Settings → Field team
- [x] Weekly plans create / publish / amend — week (current or N ahead), days within min / max, activities with targets for all or per agent, assignees by team / agent type / named agents; publish (push, phone, weekly airtime allowance); amend after publishing as a new version with reason; detail with per-agent progress grid and planned communities map; close
- [x] Budget requests — `/app/budgets` list or board: WAB number, trips, categories, total, manager and finance decisions, deductions, net; phone M11: trips with date, community, activity target slices, costs with daily and weekly limits shown live; blocked when last retirement is open or a report blocks budgets
- [x] Manager review — workflow step `budgets.approveManager`; an extra operations step when an open report requires it
- [x] Finance review — workflow step `budgets.approveFinance` with amount override and reason
- [x] Wallet edit — agent detail, permission `agents.editWallet`, name lookup, change log
- [x] Payout net of carry-forward — outstanding carry-forwards deducted oldest first; deduction preview; pay by mobile money (payments engine); retirement opens on payment
- [x] Absorb with carry-forward — when deductions cover the budget, nothing is sent and the retirement still opens
- [x] Weekly airtime / allowances — publishing a plan creates the weekly airtime run for its agents
- [x] Retirements + receipts — `/app/retirements`: receipts per category with possible-duplicate warning, approve / reject each with a reason in one batch; the agent resubmits rejected ones from the phone; categories without receipts are accounted from the budget
- [x] Unused funds + refunds — agent declares unused amount with a company reason; finance confirms one or more refunds with proof → Retired
- [x] Under-spend carry-forward — unaccounted money at the end of a retirement becomes a carry-forward deducted from the next budget
- [x] Performance penalty — run on demand or by the scheduled job: preview each agent's achievement and band, post once per week as penalty carry-forwards; waive / appeal requested by one person and approved by another
- [x] Achievement measurement — `/app/achievements`: week selector, agents × activities from the metric definitions (planned communities attribution explained), drill into the records counted, manual entry for supervisor-entered activities, "Recompute week" (also a scheduled job) updates each agent's week target %
- [x] Monthly maintenance allowance — `/app/allowances`: run for a month with an eligibility preview (threshold, tiers by achievement), approval by another user, bulk pay with MMA reference, Eligible → Pending → Paid / Failed, frozen once paid
- [x] Agent scores — `/app/scores`: score card per agent type (Vitara Conservation and CEO templates, weights total 100), year selector, leaderboard, breakdown with targets and points, trend by month, "Recalculate now" (and scheduled job)
- [x] Manager scores — average of each supervisor's agents
- [x] Commission periods — `/app/compensation`: from / to, approval window (enforced), In review → Confirmed → Paid; lines generated from rate cards with progress; payroll CSV export
- [x] Commission lines + rates + eligibility — items per rate card (achieved, counted, rate, amount) with notes such as "Workshop WS-… excluded: 12 attendees, min 15"; rate cards editable in Settings → Field team
- [x] Two-level approval — first approval `compensation.approveFirst`, second `compensation.approveSecond`, two different people, not on one's own line; reject / hold with reason; bulk pay skips agents whose report blocks payouts
- [x] Agent self-service (M12) — phone: cash position with carry-forwards, commissions with item lines and notes, score breakdown, reports with answers, notifications inbox
- [x] Devices per user — agent detail Devices tab lists each phone (model, OS, app version, push token, last seen, status) with Sign out device / Require update; the demo phone window registers as a device at sign-in

## Buying (Scope 4)

- [x] Purchase request create / approve / reject / hold — Purchase requests page: list + Kanban, tabs All / Waiting for me / Upcoming / Past / Archived, filters, risk flags; New request sheet (price from the zone list, tolerance warning, override reason, sourcing model, unit conversion); approve / hold / reject / resume from the drawer through the workflow engine
- [x] All PR statuses — Vitara and Kakao Ivoire status sets, current step, disbursement and reconciliation status columns
- [x] Mobile status updates — `/m/buying`: the agent's requests with status, home alerts link to the request, confirm funds received, sign the receipt, approve / hold / reject when the role allows, approval timeline
- [x] Price update — above the list price the request goes back for approval (PRICE_UPDATE), price history kept
- [x] Rate confirmation
- [x] Full / partial disbursement — tranches with amount and weight, partial count limit from Buying rules
- [x] Cash advance payout — 3-step pay modal (lookup, charges, maker–checker), failure + retry (Demo panel → "Next payout fails"), partial tranches with weight
- [x] Manual disbursement + funds received — proof upload; agent's "funds received" simulated from the Demo panel until mobile [9]
- [x] Ticket activation — direct-payment requests
- [x] Receipts + signature — printable receipt (company legal name), agent signature image
- [x] Reconciliation statuses — Fulfilled, Overpaid, Refund agent, Receive refund, Reconciled; direct payment: Ticket activated / Partially paid / Fully paid; auto-matched chip; tolerance auto-reconciles
- [x] Agent refunds — full / partial with proof, or simulated mobile-money collection; pay the agent the difference
- [x] Manual write-off — within the company limit, permission + reason
- [x] Archive / export / list filters — archive, CSV export, saved tabs, column picker
- [x] Farmer purchase sync — `/m/buying/purchase`: request → farmer (search, NFC tap, card scan) with debt check → weight (manual or read scale) → bags (scan each, or one consolidated bag shared by several farmers with live total vs packaging min / max) → scale photo, voice note, GPS → cash with farmer signature, or direct mobile money (wallet, name check, pay now) → receipt with SMS. Offline purchases wait in the outbox; Sync writes them, sends the SMS receipts, the web shows a toast and auto-reconciliation runs
- [x] Debt blocking — block / warn / deduct per policy on web purchase entry and the purchase banner; Abena Issah blocked
- [x] Bags / QR — bag registry (`/app/purchases/bags`), scannable QR codes, status, warehouse, history (purchase → PRE → inbound), per-farmer contributions
- [x] Consolidated bags — several farmers per bag, kg each, within packaging bounds
- [x] Barcode replacement — replace a damaged bag: new code, weight variance and who did it logged; purchases follow the new code
- [x] Voice notes — `/m/buying/voice`: Twi / Dagbani / Hausa / French, 3 s waveform, scripted transcript parsed into farmer and kg, continues into the purchase with the voice note attached; simulated player on the web
- [x] Scale photo — captured on the phone (required step), shown in the purchase drawer
- [x] Wallet edit — payout wallet on a purchase, permission-gated, locked once payment starts
- [x] Purchase list tabs — Cash-advance, Direct-payment, Unpaid; every PRD column incl. evidence icons and consolidated reference
- [x] Purchases dashboard (aggregator thresholds) — volume, spend, farmers, averages, smallholder vs aggregator split, top 3 agents and communities, cost per bag from PREs, purchases over time
- [x] Related unpaid purchases — purchase drawer offers paying the request's other unpaid purchases together; bulk pay from the list (same request, up to the company batch size)
- [x] Sourcing export — CSV export of purchases and requests
- [x] PRE create / 4-level approvals / hold / resume / disburse / receipt / edit / wallet — catalogue lines with basis, default rate and caps, bag scan when required, payee wallet, edit only before the first human approval, MoMo or manual payment, printable receipt; agents create PREs on the phone too (`/m/buying/pre/new`, offline-capable)
- [x] Pending inbound trigger — paying a PRE whose expense type triggers inbound creates the expected delivery at the agent's warehouse (or the company hub) and moves its bags in transit
- [x] Price board — current price per commodity × zone, change history, paid vs list chart, suggested price (median paid within the tolerance band)
- [x] Aggregator registry — `/app/aggregators/suppliers`: individual / company, contact, address, ID / KYC documents, payout by mobile money or bank (bank list per country), status Pending approval / Approved / Blocked, purchase history; new suppliers need approval by someone other than their creator, blocking needs a reason, payout edits are logged
- [x] Aggregator purchase create / approve / reject / disburse — `/app/aggregators`: list with every PRD column, views and filters, CSV export; create with supplier search or a new supplier inline, unique PO number, bags × weight per bag, price from the list with tolerance and override reason, deal currency and exchange rate (company-currency total shown), includes PRE, PO file and optional weighbridge report, aggregator-threshold hint; approval through the workflow engine; disburse in part or in full by mobile money / bank (payments engine, maker-checker) or manual proof, never above the total and only once the supplier is approved
- [x] Aggregator expenses — ACSPRE (`/app/aggregators/expenses`): bags and lines from the company catalogue (Vitara template: the 40 logistics lines, editable in Settings → Buying rules → Expense catalogue alongside PRE lines), caps, payee wallet, two-step approval, edit only before the first approval, mobile-money or manual payment, printable receipt
- [x] Delivery details — load truck (driver, contact, plate, bags and kg loaded, waybill) → In transit
- [x] Proof of delivery — customer, bags / kg / t delivered, unit price, weighbridge report, invoice, quality report → Delivered; the result is previewed and computed with the company tolerance
- [x] Aggregator refunds / reconciliation — receive refund (goods on a new PO with bags and kg, or money with proof), refund the supplier (proof, or pay the difference by mobile money), Fulfilled → Mark reconciled; money and volume reconciliation side by side
- [x] Commodity catalogue — Settings → Commodities: names per language, codes, aliases, HS codes, units, quality parameters, grades, thresholds, EUDR and scoring flags
- [x] Units — Settings → Units & packaging: units and conversions, packaging profiles, conversion check
- [x] Price lists — Settings → Price lists: commodity × zone × grade, effective dates, tolerance, premiums, change approval switch, price history

## Money (Scope 5)

- [x] Payable types — all 12 types pay through the engine: agent cash advance, PRE, single and bulk farmer purchase, aggregator purchase and expense, farmer support, loan refunds, weekly budgets, monthly allowances, commissions, warehouse expenses
- [x] Payment preview + name lookup — Payees step: network detected from the number, provider override, "Name on wallet ✓" or mismatch warning that must be confirmed
- [x] Disburse with charges — Charges step: provider fee (tiers, caps, payer), withdrawal charge per provider (% or flat, "include withdrawal charges"), tax, extra charges, total, who pays
- [x] Extra charges — picked per payment from the company list (company- or payee-paid)
- [x] Bulk farmer payment — select unpaid direct-payment purchases → one batch, progress and result per payee
- [x] Webhook / status updates (simulated) — Processing → provider callback (Successful / Failed with reason / Unknown), timeline and raw provider response on every payment
- [x] Status check — "Check status" on Unknown payments (pay modal results, drawer, list)
- [x] Payment history / stats / export — Payments page: every column, filters (type, provider, initiated by, period), views, stat cards, by type / by provider charts, CSV export, retry selected
- [x] Maker–checker — above the company threshold a second person with payments.check approves (never the maker), bulk approve or reject from the Awaiting checker view; notifications to checkers
- [x] Limits & controls — per-payment and daily limits per role (Settings → Roles) and per provider, wallet balance check, blocked with an explanation
- [x] Reversal — mark a successful payment reversed (reason), wallet credited back, payable reset
- [x] Wallet balance — Wallets & balances: card per provider wallet, low-balance alert, paid out today, transactions (payouts, reversals, collections, top-ups), simulated top-up request
- [x] Providers per company / country — Settings → Payments: providers, masked credentials, wallet names, per-payment and daily limits, withdrawal charge
- [x] Fee tiers / tax — fee tiers, tax, extra charges, maker/checker with threshold, batch size, live fee calculator
- [x] Phone validation by country — libphonenumber-js on farmer registration (web and phone), imports, agent invites, My account and the demo form
- [x] Collections — mobile-money collection request (agent refund from Reconciliation); the agent's phone shows the approval prompt (PIN); approved money credits the wallet and records the refund; Collections view on Payments
- [x] Weekly budget / allowance / support payouts — support, weekly budgets (net of carry-forwards), monthly allowances and commissions pay through the payments engine with bulk runs
- [x] Money storage and formatting — integer minor units + currency, only through `formatMoney()`

## Farmer support (Scope 6)

- [x] Support intake — web sheet and phone wizard (M6): group, primary + secondary support, amount per farmer (capped by the type maximum), ability to pay, agroforestry interest, farmers picked from the group, GPS
- [x] Support types / sub-types — Settings → Support & loans: name per language, code, kind, unit, sub-types, maximum, provider needed, paid to, evidence required, scoring, recoverable (Vitara: cash, ploughing, 8 farm inputs, agroforestry; Kakao Ivoire: inputs, cash)
- [x] Ability to pay — company list, per farmer line, dashboard donut
- [x] Voice notes — leader and witness recordings on the request, fulfilment audio per farmer, played back in the drawer
- [x] Group scoring gate + board — a group with unscored record documents holds the request at "Waiting for score"; the manual review on the group releases it to approval; board and list views with saved views
- [x] Approval per service — dialog per service: amount per farmer, provider and arrangement, expected kg; also from the dashboard queue (opens the dialog)
- [x] Reject / hold — workflow buttons with a required reason
- [x] Amount edits — per farmer before approval, old → new kept on the line and in the activity
- [x] Agent confirmation + opt-outs — phone: here / absent / opted out per farmer, then confirm
- [x] Group wallet — confirmed or corrected by the agent at confirmation; used for the MoMo payout
- [x] MoMo and manual disbursement — pay the group, each farmer, or the provider through the payments engine (maker–checker above the threshold); manual with proof; loans open at payout
- [x] Fulfilment proof — audio (+ GPS) per farmer on the phone
- [x] Group fulfilment status — Pending / Partly / Fully fulfilled; the request moves to Fulfilled
- [x] Declined refunds — refund a farmer who opted out after payment (method, reference, document)
- [x] Service providers — list, drawer with jobs and amounts, add/edit (services, offers, location, wallet)
- [x] Support dashboards (all / cash / ploughing / input / agroforestry) — KPIs, disbursed by district (top N) and by year, ability to pay, inputs given
- [x] Recovery windows — list and calendar, create/edit with overlap and date checks, reminders, days left
- [x] Recovery request lifecycle — Manager review → Finance review → Activated → Partly / Fully recovered, or Rejected (only before any repayment)
- [x] Manager review — recovery commodity, price per kg (list price prefilled), excess price
- [x] Finance activation + implicit purchase request — excess price change needs a reason; a linked direct-payment purchase request is created (company switch)
- [x] Repayments cash / produce / mixed — web dialog and phone (M7) with quote, mode, weight (scale), cash + receipt photo; receipt with the new ledger
- [x] Bag barcode for produce — scanned on the phone, typed on the web
- [x] Excess purchase — produce beyond the balance is bought on the linked request at the excess price
- [x] Cash confirmation — finance confirms the receipt photo (Repayments → Cash to confirm)
- [x] Loan ledger (interest, penalty, waterfall, tolerance, rounding) — ledger table per loan, balance chart, print; Vitara and Kakao Ivoire terms (tested)
- [x] Settlement quote — cash vs produce with volume needed, and a what-if date slider
- [x] Debt blocking — overdue active loans block (or warn / deduct) at purchase; "Blocked at purchase" view; unblocked when settled
- [x] Overpayment refunds — "To refund" view, refund by MoMo or manually with proof
- [x] Recovery feedback — experience, would borrow again, comment (phone); shown in the drawer
- [x] Recovery views / exports / dashboard — requests board/list, loans and repayments views, CSV exports, expected vs recovered, rate by district / agent / group, ageing
- [x] Legacy allocations — read-only archive with repayments and voice notes; migrate one into a loan

## Inventory and sales (Scope 7)

- [x] Warehouses — list and map, type, place, officers, capacity, stock by commodity, utilisation, open discrepancies; detail with stock (by commodity, by bag, ageing), movements, expected, discrepancies, counts, expenses, officers, activity
- [x] Stock balances — bags in stock per warehouse; every movement keeps the balance before and after
- [x] Pending inbound — expected deliveries from paid PREs (bag list, source agent, kg) and from transfers; on the officer's phone
- [x] Inbound with tag statuses — Original / Missing / Replaced tag / Weight top-up per bag, web and phone (M8)
- [x] Discrepancies — missing and weight, expected vs received, variance kg and %, Open / Auto written off / Resolved, resolution type; list, filters, export
- [x] Tolerance auto write-off — under the commodity and movement tolerance, with a status and an activity note
- [x] Physical resolution — bag returned, tag replaced, written off with a reason
- [x] Weight reimbursement allocation — top-up bags go to the oldest open weight discrepancies first, allocation shown
- [x] Agent repayment + finance review — owed = lost kg × blended purchase/loan-produce price (or list price) + logistics share for missing bags; agent pays on the phone with proof; finance approves in full, in part (balance stays) or rejects with a reason
- [x] Outbound — pick or scan bags; bags out of stock
- [x] Transfer out / in pipeline — bags in transit, expected at the destination for its officer, received with the same bag statuses; the phone shows each step (received, missing, written off, weight, stock)
- [x] Transfer weight bounds — each bag checked against the packaging min/max and the transfer tolerance; on receipt the whole load is checked against the company's out-vs-in percentage: above it the transfer is flagged Out of bounds (web and phone), logged and the resolvers notified
- [x] Stock counts — scheduled (company frequency) or ad hoc, scan on the phone (blind option), expected vs counted, by agent and commodity, photos, adjustment request approved by someone else
- [x] Warehouse expenses + 4-level approval — company expense types (Settings → Inventory rules), lines per payee, Vitara 4 people / Kakao Ivoire 2, MoMo per line or manual proof, Pending / Partial / Full / Rejected
- [x] Dispatch (direct + inventory) — from inventory loads pending outbounds (commodity must match the contract) or bought direct from purchase requests; client, optional contract, loading point, driver (name, phone, licence image), truck (plate, image), waybill, expected kg and t; outbounds are marked as loaded
- [x] Dispatch approval — workflow from Settings → Approvals (Vitara: logistics/operations, Kakao Ivoire: same); the creator can't approve; on the dashboard queue
- [x] Shipment statuses + tracking — Pending → In transit → Arrived → Delivered → Verified (+ On hold); truck GPS and ETA updates, map with the truck pin, step-by-step timeline
- [x] Verification + documents — weighbridge report, invoice, optional quality test, delivered weight and bags, unit price, amount; Documents tab with add and download
- [x] Sale number — issued at verification from the per-client sequence `SN-{clientCode}-{seq:4}`; the buyer and the sales team are told
- [x] Impact metrics — snapshot on each order and live on Traceboard: farmers, communities, women share, children per farmer, trees planted, plots mapped, EUDR %; which KPIs buyers see is set in Settings → Sales rules
- [x] Sales contracts (spec, terms, packaging, statuses, fulfilment, documents, officers) — created from templates, quality spec from the commodity, payment schedule from the terms with due dates, mark received, overdue flags, Draft / Agreed / Order created / Fulfilled (with tolerance) / Cancelled, orders and deliveries chart, signed contract upload, printable contract with the company as seller
- [x] Traceboard supplier view — buyers served, delivered, amount, orders in transit, delivered by month and commodity, top customers; share settings per buyer (orders / traceability / impact) on the data-sharing grant
- [x] Traceboard buyer view — buyer companies see only Traceboard, branded with the supplier's logo: total weight, amount, orders, crops by weight, upcoming dispatches, farmers and communities, impact, certifications, trace map; only for the buyer's own client record and only while the grant shares orders
- [x] Order detail + document download log — buyer order drawer with order and sale number, kg and t, driver, truck, timeline, trace to source (communities sized by kg, plot polygons by EUDR status), impact, documents; every download is logged with the person and company
- [x] Insights request — buyer asks a supplier (optionally about one order); supplier answers from the Traceboard inbox; both are notified
- [x] Shipment notifications — In transit, Delivered (action required), Verified to the buyer's Traceboard users and the supplier's sales team, with supplier branding in the text
- [x] Carbon projects — inside the company (no new company or admin; permission checked): standard, start, baseline, species targets, communities and plots, monitoring plan, partner; trees assigned, survival, CO₂ estimate with editable factor per species, printable report

## Trees and land (Scope 8)

- [x] Nursery registration — web and phone (M9): name, community, agent, GPS, fenced, water source, material, batches, photos; code `NUR-{seq:3}`
- [x] Representative — name, gender, phone
- [x] Images / agreement — profiling, primary and secondary monitoring images; establishment agreement upload
- [x] Nursery monitoring rounds — company plan (Vitara: Primary at 21 days, Secondary 1–3) with due dates and overdue chips; per-batch figures on web or phone
- [x] Nursery dashboard — nurseries, germination %, survival %, seedlings alive, by species, chart by day / month / year
- [x] Nursery list / detail / map / batch history — list or map, filters; drawer with profile, batches, rounds, images, agreement, activity; germination and survival per batch over rounds
- [x] Batch numbering — `NB-{yy}-{seq:3}`
- [x] Seedling sourcing — from a nursery batch or an outside supplier, quantity, date, cost; codes generated with the species prefix in the background (progress bar)
- [x] Seedling stock — by species: sourced, in nursery, with agents, with farmers, planted, alive, unassigned
- [x] Assignment to agent / company — from a lot to an agent, or to another company with consent (accept / decline)
- [x] Nursery → farmer assignment — straight from a batch (web and phone), codes issued, batch disbursed count updated
- [x] Seedling allocation — phone: farmer → species → scan or type codes (count must match, only codes the agent holds), max per farmer; each code becomes a tree; allocations list with a timeline per agent
- [x] Tree monitoring — due list by round, scan the tag, the company's species form on the phone (alive / dead with cause, height, health, pests, photo, GPS) or not found
- [x] Tree list / detail / export — code, species, farmer, community, plot, planted, last visit, round, state, height, health, issues, agent; visit history; export limited to the company's date range
- [x] Tree maps — clustered pins coloured by state, plot outlines, filter by species and round
- [x] Tree dashboard — disbursed, planted, farmers with trees, alive %, average height, survival by planting month, species and round, causes of death
- [x] Tree / community / farmer tree scoring — community score counts trees planted, alive and average health; farmer score has a tree-survival component (farmers without trees keep full points)
- [x] Health score — from the species form's rating less issues found, 0–100
- [x] Conservation KPIs / rates — Vitara Conservation score card (farmers profiled, farmland, parkland, seedlings, trees monitored, farmers trained) and Conservation rate card; survival rates on the tree dashboard
- [x] Field mapping — phone: walk the boundary (points appear with live area and accuracy) or tap points; web: draw, drop a point, or import GeoJSON / KML; edit vertices
- [x] Plot list / detail / images / agreement — plot ID, type, farmer, community, area vs declared, geometry, precision, EUDR status, trees (linked or density estimate), agreement, last monitoring; drawer with map, validation, purchases and lots, monitoring, files, activity
- [x] Mapping dashboard — plots by type, total and average area, % with a polygon, trees per plot, by agent
- [x] Plot monitoring — company questionnaire by land type (Vitara template: chemicals, tree cutting, farming activities, livestock, fencing, bushfires, fire protection), due list on the phone
- [x] EUDR validation / area / deforestation check / DDS export — closed ring, no self-intersection, ≥ 6 decimals, polygon over 4 ha, overlaps; area from the geometry; check against the bundled forest-loss layer (cut-off 31 Dec 2020) with Clear / Risk / Not checked on the map; compliance overview; lots from dispatches; statement with GeoJSON, summary PDF and simulated EU TRACES submission (blocked while plots are at risk or unchecked)

## Forms and training (Scope 9)

- [x] Form builder — `/app/forms/:id`: palette (37 types in 7 groups, click or drag), canvas with sections and drag-to-reorder, settings panel (labels and help per language, field key, required / required-if, default, placeholder, validation incl. regex and date range, inline or shared options, "Other", randomise, scales, media limits, record type, table rows × columns, formula, maps-to field, sensitive), preview web (EN/FR) and mobile, version history with restore, publish with change summary; AI draft (scripted topics, Claude when a key is set); shared option lists page
- [x] All question types — every type renders on web and mobile, with simulated camera, GPS accuracy, boundary walk with area, QR / NFC / thumbprint, audio and signature
- [x] Skip / display logic — show-if, required-if and jump-to / end-form with AND/OR groups on earlier questions (incl. multi-select), section logic, calculated fields
- [x] Assignment + deploy — all agents, by role, agent type, location or named users; target per agent and due date; reach count
- [x] Lifecycle incl. test — Draft → Test (test users, responses tagged) → Live → Closed; schedule start / end; publishing creates version n+1, responses and records keep their version
- [x] Mobile survey delivery — `/m/surveys`: assigned forms with targets and due dates, subject pick, step-by-step renderer, drafts, offline save to the outbox and send on sync; "needs fix" items return to the phone
- [x] Responses + media — responses table (ID, version, subject, agent, date, GPS accuracy, status, completion) with filters; detail with photos, map, subject link, edit with history
- [x] Review statuses — approve, reject, send back with comment (→ mobile task + notification), resubmit keeps the number
- [x] Analytics — per question by type (choice counts, averages, medians, Likert distribution, NPS), completion, responses per week, map; filters by date, agent, location, status, version
- [x] Summary — totals, average completion, approval rate, agents
- [x] Export — Excel with chosen columns; sensitive answers masked without `farmers.viewSensitive`
- [x] Subject binding — profile forms drive web and mobile registration, farmer list column options and report fields (Journey 9); Settings → Forms picks the form for each record type
- [x] Training catalogue / topics — `/app/workshops/catalogue`: name per language, category, duration, materials, linked quiz form, audience, active; Vitara 14 topics, Kakao Ivoire 8; starter topics by sector (shea, cocoa, coffee, cashew, grains) skip ones already there
- [x] Workshop planning — bulk plan sheet: one location, then rows of topic, facilitator, community, group (optional), expected attendees, date; each row gets a `WS-{yymm}-{seq:3}` number
- [x] Status — Planned / Held / Cancelled / Archived; list with saved views, facilitator and community filters; month calendar; overdue badge when a planned date has passed
- [x] Edit / archive / delete rules — Settings → Workshops and training: held workshops editable for N days (Vitara 3; afterwards only archive with remarks), delete planned only, cancel with reason; held ones edit the location only
- [x] Export — CSV of the filtered list (number, title, date, location, community, group, facilitator, expected, actual, status, photos, rating) and of the catalogue
- [x] Dashboard — created, held, upcoming, cancelled, unique farmers trained, attendances; attendance by topic and by facilitator, held per month, average rating by facilitator
- [x] Attendance + ratings + comments — phone M10 (`/m/workshops`): today's and upcoming → start with GPS → attendance by NFC tap, card scan, thumbprint (simulated readers) or search, plus named guests → 1–5 rating and comment per farmer → photos → finish (commission check against min / max) → feedback forms (workshop feedback binding) → send, offline through the outbox; eligibility rules (community or group members only, guests, rating required) enforced on the phone and again on sync; web detail lists attendees with method, rating, comment, time, feedback results per question, "counts for commission" badge (J9 bounds); farmer Trainings tab and community Workshops tab
- [x] Images — photos taken at the end of the session, shown on the workshop's Photos tab with who and when

## Platform services (Scope 10)

- [x] Dashboards + caching — widget board: ask bar, setup checklist, KPI row, My approvals with inline Approve / Hold / Reject, purchases by week, volume by commodity, top communities, payouts by provider, recovery progress, stock by warehouse, field map, alerts, wallets, activity; customise (drag, resize, add from the library, remove), saved per person or as the company default, role-based default layouts; every widget gated by module and permission; module dashboards reuse the widget system in their phases
- [x] Exports / report builder — `/app/reports`: library of the 17 standard exports (read-only, copy to change); builder: entity → columns (incl. farmer profile form fields) → filters (is / contains / at least / at most / between) → group by (dates by month) and sum → table, bars, line or donut, live preview; save, share with roles, schedule daily / weekly email to roles (job "Report schedules"); export XLSX / CSV with headings in the viewer's language and money in company currency; PDF view (print-ready page); exports above 500 rows run as a background job with progress and a link that expires after 24 h; personal columns masked without `farmers.viewSensitive`; every export written to the audit log
- [x] Email — every email (reset, invite, approvals, payment failures, scheduled reports) written to the outbox; `/app/notifications` → Outbox with branded email preview, status Sent / Delivered / Failed with reason, Send again
- [x] SMS — payment and receipt SMS in the outbox with SMS-bubble preview, character / part count, failure reasons (number not reachable…)
- [x] Push — push messages to agents in the outbox with lock-screen banner preview; failed when the device's push token expired
- [x] Recovery banner / reminders — open-window banner with days left on the agent's phone; push and SMS switches per window; the daily "Recovery reminders" job texts farmers with a balance and pushes their agents, at most weekly per window, shown as "Last reminders" on the window
- [x] Offline sync protocol — every phone save goes through one queue: applied at once when online, kept in the outbox when offline; Sync screen with counts by type, data usage, per-item results, errors kept for retry, and conflicts (the office changed the record first) resolved with Keep office version / Send mine; stores sync across tabs
- [x] Sync logs (scoped, private, retention) — `/app/sync`: every phone sync logged per type (44 sync types listed), with agent, device, app version, sent / created / updated / failed, Success / Partial / Failed, duration; detail with request / response JSON, personal fields masked unless `sync.viewPayloads` + `farmers.viewSensitive`, and what to tell the agent per error kind; live phone syncs log too; retention from Data & privacy with next purge date and "Run purge now"
- [x] Devices — Devices tab: person, model, OS, app version (below-minimum badge), push token, last seen; Sign out device (the phone returns to sign-in) and Require update (the phone's next sync is refused until it updates); app-version chart and minimum version setting
- [x] Activity history (structured) — `{key, params}` events rendered via `t('activity.' + key)` in the same feed on every record's Activity tab
- [x] Audit log — `/app/audit`: immutable list (no edit or delete anywhere) of settings, people, money, device and export changes with actor, record, action in the viewer's language, before / after field diff, IP, device and GPS; filters by person, record, action, dates and text; XLSX / CSV export; Platform audit for the platform owner
- [x] Scheduled jobs — `/app/jobs`: weekly achievements, performance penalties, monthly allowances, score recalculation, recovery interest accrual, data retention purge, dashboard cache refresh, report schedules, payment status polling; schedule and next run in the company time zone, last run, status, duration, Run now, run log
- [x] Backups (platform) — backups job on the platform owner's Scheduled jobs page with a snapshot log (simulated)
- [x] Error reporting — n/a in the prototype (noted)
- [x] AI assistant — Ask your operations: dashboard bar with 4 suggestions and /app/ai with conversation history; 24 scripted EN/FR intents over company-scoped data (`src/data/ai-intents.ts`, tested for isolation); answer cards with sentence, chart, table, “Open in …” links, “Explain how this was calculated”, CSV export; module and permission checks; optional Claude fallback when `VITE_ANTHROPIC_API_KEY` is set
- [x] Knowledge base — `/app/help`: searchable markdown articles, global and per company (Vitara and Kakao Ivoire have their own), topics, EN / FR with "not translated" badge; company admins write and edit their own; quick links to keyboard shortcuts, guided tours, mobile previews, API reference and Reset demo data; "What's configurable here" stays in the ? menu
- [x] Book a demo — book-a-demo / contact form with country phone validation → confirmation → Platform → Leads

## Hard-coded values (Scope 11)

- [x] Every item in Scope 11 appears as an editable setting with the Vitara value as the template default — 27 Settings pages edit workflows (visual builder with drag-to-reorder, conditions, parallel, auto, separation of duties, flow diagram, try-a-record), numbering, commodities, packaging, price lists, providers, fee tiers, buying rules, loan terms, inventory tolerances, agent types, budgets and penalties, notifications and templates, SMS/email, integrations, security, privacy and mobile; Reset to template restores the company's starting values

## Quality bar (PRD 15, Phase 18)

- [x] Build, lint and tests pass; quality tests check that no record points at another company's record, that components have no hard-coded English, and that every literal translation key exists
- [x] Every list: loading skeleton and error with Try again (Demo panel → Screen states), empty state with an illustration (helpful actions where the company has nothing yet), filtered-empty with Clear filters
- [x] Page error boundary with Try again / Reload; skeleton while a page's code loads
- [x] Tours on every page (built from the page's title, action, stats, tabs, filters, table and help), started from the page's ? button or Help → Replay tour; they never open by themselves
- [x] Motion — page fade-and-rise, list stagger, stat count-up, drawer slide, success toasts; all off for people who prefer reduced motion
- [x] Responsive — 65 routes checked at 1440, 1024, 768 and 390 px with no horizontal overflow; tables become stacked cards under 768 px; sidebar → icon rail → sheet menu
- [x] Dark mode — same routes in dark; text on brand-coloured and status-coloured surfaces picks a readable colour, also for company brand colours
- [x] Accessibility — axe-core (WCAG 2 A/AA) on every route in light and dark; colour contrast AA (muted text, status colours, avatars), names on every control, keyboard-reachable table rows and cards, focusable scroll areas, visible focus rings, skip link
- [x] Performance — each page loads on demand; the demo-data generator downloads only on first visit or reset; first page ≈ 760 KB gzipped; lists paginate (no more than 15–50 rows in the DOM)
- [x] All 15 demo journeys run end to end in the browser with no console errors (external map tiles are blocked in the test sandbox)

## Design refresh (after Phase 18)

- [x] Compact web design system: 14 px base text, 36 px buttons, 40 px inputs (36 px in filter bars), radius 8 / 12 / 16, neutral hairline borders, quiet sentence-case labels, layered shadows for floating surfaces
- [x] The phone app keeps the PRD's large controls (56 px inputs, 52 px buttons, uppercase labels) through `.mobile-ui`, which also covers its pop-up sheets
- [x] Detail drawer floats with a margin on every side, rounded corners and a soft shadow
- [x] Label / value details in bordered cells with hairlines between them (drawer overviews and form answers)
- [x] Dashboard key figures as one divided metrics strip; tables with a quiet header row and neutral hover
- [x] Deviation from PRD 6.1 component sizes on the web (52 px buttons, 56 px inputs, uppercase labels), made on request for a cleaner, denser look
- [x] Premium pass: warm ivory neutrals in light and dark (contrast checked), Newsreader display serif for page, drawer and auth titles, roomier page margins
- [x] Dashboard: key figures as one strip with 12-week sparklines and change vs the previous 4 weeks; widget cards with title and one-line description; approvals with document icons and a compact approve / hold / reject group; alerts with tone icons; wallets and activity timeline restyled
- [x] Charts: card tooltips (text in ink, swatch for colour), dashed recessive grid, smooth area under single-series lines, thinner donut with a centre total, ranked bars as label + value with a thin track (values always printed)
- [x] Phone app in a device frame on desktop: titanium-edged phone with side buttons, camera island, live status bar and home indicator, scaled to fit any window height; full screen on a real phone or the phone-sized window
- [x] Phone screens: wallet-style cash card, icon tiles for plan and quick actions, softer alert cards, glass bottom tabs and wizard footer, rounder lists and inputs
- [x] Warehouses redone: cards (default), table or map; each warehouse shows total stock and bags, one stock-mix bar by commodity with the top three, capacity used with kg free, officer, deliveries expected and open discrepancies; detail Stock tab has a summary strip, a "What's in stock" table (bags, weight, share, oldest bag; click to filter), one stock-age bar with a 90-day warning, and a filterable bag list sorted oldest first
- [x] Fix: stacked column charts (Traceboard deliveries by month, tree survival by planting month) have a fixed height again; they grew without end inside stretched grid cells
- [x] Detail drawer actions in a fixed bar at the bottom of the drawer, grouped the same way everywhere: tertiary actions (archive, open record) on the left; secondary, then destructive (reject), then the primary action (approve, retry) on the right; status banners on their own row above; one button height; hidden when a record has no actions. The Demo button moves to the bottom-left while a drawer is open
- [x] Key figures on every list page in the same divided strip as the dashboard (one bordered card, hairlines between figures, clickable figures highlight on hover)
- [x] Calmer top bar: language and theme moved into the account menu (avatar → Language, Theme)
- [x] Sidebar sections collapse and expand (remembered in this browser; the section of the current page always stays open, collapsed sections show a page count); pin any page to a Pinned group at the top (per person)
- [x] Muted map tiles (CARTO light, or dark in dark mode) on every map
- [x] Lists with two or more filters show one Filters button (count badge, panel of filters, Clear filters) and removable filter chips under the toolbar; a single filter stays inline
- [x] Trees & land overview (`/app/land`, first in the Trees & land section): six key figures with explanations (trees planted and survival with 12-month trend lines, land mapped, EUDR-ready plots, seedlings in stock, CO₂ a year); seedling-to-tree pipeline; a "Needs attention" list (plots at risk or not checked, boundaries to fix, trees and plots due a visit, overdue nursery rounds, pending transfers, draft statements); survival by planting month; plot compliance donut; plot map; species table; nurseries and carbon projects. Blocks for switched-off modules are hidden
- [x] Table column explanations: headers with a dotted underline show what the column means on hover or keyboard focus, in English and French, across every table (descriptions are keyed to the header label, so drawers and settings tables get them too)
- [x] Status explanations: hovering any status badge says what the status means and what happens next; tree state (alive, dead, not found) and deforestation check (clear, risk, not checked) badges too

## Feedback (bug and feature reporting)

- [x] Send feedback from anywhere: Help menu (?) → Send feedback, the command palette (⌘K), the Feedback page, and the phone app's Me screen
- [x] Form: bug / feature / improvement, title, description, severity for bugs, optional screenshot (downscaled before saving); the page, device, screen size, language and app version are attached automatically; inline validation in English and French
- [x] Feedback page (`/app/feedback`, open to everyone): your company's reports with views (all, mine, bugs, ideas), status filter and search; "Me too" votes; detail drawer with the description, screenshot, context, a conversation thread and activity
- [x] Platform owner triage: sees every company's reports (company filter), moves them through New → Under review → Planned → In progress → Done (or Not planned) and replies; the reporter is notified of each status change and reply, and the owner is notified of new reports and the reporter's replies

## Performance and maps
- [x] Faster first load: libraries live in their own long-cached files; French strings, the charts library, guided tours, maps and spreadsheet export load only when they are needed (startup JavaScript went from 796 KB to 522 KB compressed)
- [x] Maps use OpenStreetMap tiles, which need no API key, shown in soft grey (dimmed in dark mode) so plots and markers stand out

## Green Tracker sprint (Trees and land enhancements PRD)

Open decisions in the PRD are built with a default and shown on screen as interim, so they can be confirmed or changed: inventory rules for returns/recalls/damage, proof of payment for buyers (required by default, a company setting), evidence per management activity (training and pest control by default, a company setting), and the export range (the company's limit, a year by default).

- [x] 1 · Tree monitoring dashboard — Tree monitoring → Dashboard: date range, agent, monitoring period and species filters; alive, dead and not-found KPIs; a period table (primary / secondary n, window after planting, visits, dates the figures come from, trees awaiting a visit). Root cause of "second and third periods show zero": periods were matched on each tree's latest round only; they are now counted from every visit. A period no tree has reached says so. Empty and error states (no misleading numbers). Farmland/parkland linking unchanged
- [x] 1 · Tree list — "Monitored in" (any period, from visits), agent filter, a Dead or not found view, last period and period due per tree, primary/secondary labels on every visit
- [x] 2 · Nursery dashboard — year, date range and agent filters; a nursery counts when it had activity in the period (sowing, rounds, management records, CCR, seedlings out), not only when registered. Germination and survival use one calculation everywhere (germinated ÷ potted, alive ÷ germinated); the Trees & land overview used ÷ poly bags, which caused the mismatch
- [x] 3 · Test data on the production map — Test data review tab: scan, reasons (test code, no farmer, test name/account, far from community), flagged records hidden from the map until checked, Mark genuine, Remove with a reason (only flagged records), removed records kept and restorable, all audited
- [x] 4 · Nursery history and traceability — History tab (newest first, Latest marked, filter by type), Latest activity column, Seedlings tab per nursery (lots, assigned, in stock, returned, damaged, movements), lot drawer with origin ("Source unavailable" when missing), trace any seedling code from Seedlings → Stock
- [x] 5 · Assignment quantities — Seedlings → Disbursement: picked up, given to farmers, returned, damaged, still held per assignment; change quantity (previous and new kept), record return, record damage, recall, unassign, move to another agent; quantity history and movement log; changes show in Allocations ("was n") and stock (returned, damaged columns)
- [x] 6 · Buyers — Assign → Buyer: individual or organisation, phone, location, contact; payment (amount, method, reference, date) and proof of payment; attach or replace proof later; "No proof yet" badge
- [x] 7 · CCR on the web — Nursery → CCR tab: add or edit (name, phone, gender, ID, role, since, notes), change history with the previous values; mobile capture unchanged. CCR column on the list ("Missing")
- [x] 8 · Management records — Nursery → Management records: training (topic, women/men, trainer, attendance sheet), pest and disease control (pest, treatment, batches), cleaning (area), grafting materials (scions/rootstock received or used, source, stock in hand), other; evidence uploads; edits keep the previous record
- [x] 9 · Monitoring exports — monitored trees (one row per visit, period, agent, result) from the tree list; monitored seedlings (nursery rounds) and monitoring work by agent (commission) from Seedlings → Reports; range up to the company limit (not 30 days); "no records" and "export failed" messages
- [x] 10 · Mobile sync — a record and its photos / farmer list are saved together or not at all (a failed upload keeps the whole item on the phone with the reason and attempt count); outcome banner after every sync ("nothing was lost"); repeat submissions of the same monitoring entry are caught and explained; Demo panel can simulate a weak signal. After a tree visit the agent returns to the monitoring list

## Trees & land team feedback (tables, summaries, carbon)

- **Tables without sideways scrolling.** Each Trees & land table opens with only its key columns (Trees 6 of 13, Nurseries 6 of 14, Plots 6 of 12, lots, disbursement, allocations and the stock table). The **Columns** menu shows or hides the rest, says how many are showing (for example 6/13), and has **Reset to default columns**. Clicking a row still opens every detail. Each person's choice is saved for each table in this browser (`viewPrefsStore`). Column choices on other tables with a column picker are now remembered too. Checked at 1280px and 1024px with no sideways scroll.
- **Summaries above the table instead of a dashboard on each page.** Trees, Plots, Nurseries, Seedlings and Carbon show a summary strip right above their table. The figures follow the page's filters, and some cards filter the list when clicked (for example "Due for a visit"). Anyone with *customise dashboard* can pick up to 6 cards for each page, saved for them, with a reset. Charts sit in a folded **Insights** section under the table (Plots, Nurseries). Trees keeps its monitoring analysis in an **Insights** tab, because that tab has its own date and period filters. The Trees & land Overview stays the one full dashboard.
- **How carbon is calculated.** The Carbon page has a "How CO₂ is estimated" section covering the steps, the formulas, a worked example and what the estimate leaves out (no measurements, baseline not subtracted, no buffer or leakage deductions, not certified). Each project's overview breaks down its CO₂ per year by species (alive trees × factor). The printed report carries the same note. A unit test pins down the formula.
