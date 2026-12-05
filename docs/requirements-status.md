# Profit Calculator: what the requirements document asks for, and where we are

Document checked: `Profit-Calculator-Complete-Development-Document-1.pdf` (85 pages, 14 Nov 2026 version).
Checked against the project on 5 Dec 2026 (code, database, the live site and the live Supabase settings).

Key: ✅ done · ⚠️ partly done · ❌ not done · ➕ extra (we built it, the document does not ask for it)

## 1. The MVP list (document A6)

| Document asks for | Status | Notes |
|---|---|---|
| 4 free calculators (profit, margin, selling price, break-even) | ✅ | Worked examples from D1 are unit tests. |
| English, Sinhala, Tamil with a language switch | ✅ | Phones get a small "EN" menu. |
| WhatsApp share, Copy, Reset, Save to my records | ✅ | Last values are remembered. |
| Login with Google | ⚠️ | Works on the laptop. Not yet working on an iPhone (waiting for details). |
| Login with phone code (SMS) | ❌ | You postponed it until the SMS price is known. |
| Login with email (code or link) | ⚠️ | The link is built. The 6-digit code boxes and "Resend in 60s" are not. No email sender is set up, so mails may not reach real customers. |
| Try without an account, then move records into the account | ✅ | No duplicates (each record has a client id). |
| Add, edit, delete entries, with 5-second Undo | ✅ | |
| Offline: entries wait and sync later | ✅ | |
| Home (today), monthly summary, chart, real profit check | ✅ | |
| Settings, CSV export, delete account | ✅ | |
| Feedback, paused screen, maintenance mode | ✅ | |
| PWA (install, offline page) | ✅ | Android install prompt and an iPhone how-to are there. |
| Small admin panel: dashboard, users, feedback, settings | ✅ | Plus audit log. |

## 2. Roles, privacy and screens (parts B and C)

| Document asks for | Status | Notes |
|---|---|---|
| Separate Log in and Create free account pages, welcome (shop setup) page | ✅ | "Welcome back" for people who already have an account. |
| Admin sees masked email/phone only, exact search only | ✅ | |
| Admin sees full data only when the user allows support access (7 days), and it is logged | ⚠️ | The switch, the access log and the database function are done. The "Support view" screen is not built. |
| Admin pages return 404 to other people; two-step login for admin | ✅ | |
| Owner screens: home, add, entries, summary, products, categories, settings | ✅ | |
| Account page with 6 tabs | ✅ | Notifications only saves your choices (nothing is sent yet). |
| Staff screens | ⚠️ | Add entry and "my entries today" work. The "You added Rs X today (N entries)" Today screen is not built. |
| Viewer screens | ⚠️ | Summary and entries (read-only) work. No Reports tab or CSV/PDF download. No "vs last month". |
| Team page and invite links (`/invite/[token]`) | ❌ | Planned for Phase 4. |
| Support role | ⚠️ | Role exists with limited admin pages. Support view screen not built. |

## 3. Dashboards (C1.8)

| Document asks for | Status |
|---|---|
| Owner: today's profit with "vs yesterday", this month's profit, latest entries, + Income / − Expense | ✅ |
| Owner: date filter (Today, Week, Month, Custom) | ❌ |
| Owner: smart insight sentence ("Stock is 70% of sales") | ❌ |
| Owner: top 3 costs and real profit on the summary page | ✅ |
| Owner: "vs last month" and best / worst products | ❌ |
| Owner: "Share summary" button | ❌ |
| Admin: users, shops, entries today, sign-ups and active-people charts | ✅ |
| Admin: visitors, calculations, funnel, top pages, countries, "change vs last week" | ❌ (needs analytics connected to the admin panel) |
| Skeleton loading, friendly empty states | ✅ |

## 4. Features D1 to D9

| Document asks for | Status | Notes |
|---|---|---|
| D5 Payments: database tables, plans seeded, `is_pro()`, `user_tier()` | ✅ | |
| D5 Payments: pricing, refund-policy and contact pages, checkout, webhooks, trial, passes, admin Plans / Revenue / Coupons | ❌ | Needs your PayHere and Paddle accounts. |
| D6 Account page | ✅ | |
| D7 Feature switches: database, rules, guard | ✅ | Core always on, "free forever" cannot move to Pro. |
| D7 Feature switches: Admin → Features page, menus that hide switched-off items | ❌ | Code groundwork is in place (`lib/features`). |
| D8 Products: two kinds, company-name suggestions, live margin, 20 free, archive | ✅ | |
| D8 Products: best first (by margin) and "best / worst" report | ❌ | The list is sorted by name. |
| D9 Categories: add, rename, hide, reorder, hidden cost, defaults per business type | ✅ | |
| Product + quantity in Add entry fills the amount | ✅ | |
| Entry history in the database (30 days) | ✅ | |
| History / Undo screen for owners | ❌ | |
| Daily cleanup of old history | ⚠️ | Function exists. Migration 0012 (the daily schedule and a restore fix) is written and tested but not yet pushed to the live database. |

## 5. Easy-to-use rules (E5)

| Rule | Status |
|---|---|
| Everyday words, 3 taps to record, today's date by default | ✅ |
| Undo after save or delete (5 s) | ✅ |
| Buttons at least 48 px, text + colour for profit and loss | ✅ |
| "+ New category" and "+ New product" inside the pickers | ✅ |
| Search in products and admin users | ✅ |
| Friendly offline and error messages | ✅ |
| Small "?" help next to margin, markup, break-even | ❌ |
| 3-step first-time tour and help pages | ❌ |
| Text size setting (Normal / Large) | ❌ (database column exists, no screen) |
| Drafts kept if the page closes | ❌ |
| Most-used categories first, recent products first | ❌ |
| Upgrade card when a free limit is reached | ⚠️ | A message appears at the 20-product limit; no upgrade card yet. |

## 6. Languages (F4.3)

| Document asks for | Status |
|---|---|
| English, Sinhala, Tamil live | ✅ |
| 11 language codes accepted by the database | ✅ |
| 8 more languages (en-GB, hi, zh, es, fr, de, ru, uk) | ❌ (postponed by you) |
| Admin switch to turn each language on or off | ❌ |
| Native-speaker check of Sinhala and Tamil | ❌ (you must arrange this) |

## 7. Technical, security and testing (F, G)

| Document asks for | Status | Notes |
|---|---|---|
| All 18 tables and 25 functions from the document's SQL | ✅ | Also 12 migrations in total, all but 0012 live. |
| Row Level Security tests (two owners, Staff, Viewer, Admin) | ✅ | |
| Secret key only on the server | ✅ | But it must be replaced because it was pasted in chat. |
| zod checks on every action | ✅ | |
| Rate limits on login, feedback, entries | ⚠️ | In-memory only, per server. Login is limited by Supabase. |
| Security headers (CSP, frame protection) | ❌ | Only HTTPS protection (HSTS) is on. |
| SEO: titles, sitemap, robots, hreflang, share image, FAQ data | ✅ | |
| Analytics: the 9 events from F4.6, with no amounts | ✅ | Vercel Hobby shows page views only; custom events need Vercel Pro or another tool. |
| Deployed on Vercel with the environment variables | ✅ | https://profit-calculator-gold.vercel.app |
| Supabase Site URL and redirect URLs | ✅ | Fixed on 26 Nov. |
| Admin account with two-step login | ✅ | |
| Test on a real cheap Android phone | ❌ | You must do this. |
| Test with 5–10 shop owners | ❌ | You must do this (guide: `docs/day-13-testing-guide.md`). |

## 8. Launch checklist (G6): things only you can do

All ❌ so far: business registration and an LKR bank account; PayHere (PLUS) and Paddle accounts; Vercel Pro and Supabase Pro; separate development and production databases; email sender with SPF/DKIM (needs your own domain); error monitoring (Sentry) and an uptime check; CAPTCHA on sign-up; Dependabot and automatic tests on GitHub; Privacy and Terms details (business name, address, country); PDPA and GDPR wording; talk to an accountant; Google Search Console; WhatsApp support number in Admin → Settings.

## 9. Later phases in the document (not expected yet)

Credit book, supplier book, daily cash count, daily reminders, monthly goal, streaks, weekly summary, PIN lock, dark mode, invite a friend, PDF reports, more than one shop, AI tips, bill scan, voice entry, VAT helper, more currencies.

## 10. Extra things we built that the document does not ask for ➕

- Admin "Two-step login" page (`/admin/security`): the document says MFA, but gives no screen.
- A profile photo upload with its own storage bucket and size/type limits.
- A list of the devices that are logged in, with real names such as "Chrome on Android".
- Date format and default currency settings; the CSV date follows your date format.
- "Account deleted" page, and deleting an account also removes the profile photo files.
- `?next=` redirect protection against fake links to other websites.
- Database safety extras: category id and key kept in sync, unique product names, unarchive counts against the free limit, `touch_last_active`, `admin_daily_stats` for the charts.
- Phone layout hardening: no sideways scrolling at 320 px in Sinhala and Tamil; tested at 7 screen sizes.
- The service worker never saves admin or login pages, and clears saved dashboard pages at log out.
- About 900 automatic unit and database tests, and many browser test scripts.
- A Figma file with all current screens (55 frames, plus 29 phone screens added).
- A testing guide for real shop owners: `docs/day-13-testing-guide.md`.

## 11. Things in the document that disagree with each other

- Staff and Viewer invites are called **Pro** in part B and D3, but **Business** (hidden) in D5. We followed D5 (Business).
- The document lists phone-code login as part of the MVP. You postponed it.
