# New spec (folder `20260612`) — what is new and what must be fixed or built

Read on 2026-12-06. Source: `D:\my project -2026-11-14\project\requerment updated\20260612\Profit Calculator Complete Development Document.md` (and the same text as PDF).

How it was compared: the new text was diffed word by word against the earlier 85-page version. The new file is about 33,000 words (the old one about 18,600). About 40% of it is new. Sections that did not change were not re-checked here; see [requirements-status.md](requirements-status.md) for those.

Database numbering: the new document calls its new migrations 0006, 0007 and 0008. Our project is already at 0012, so ours become **0013, 0014 and 0015**. The SQL in the document must be adapted to our tables (for example our entries use `category_id`), as was done for the earlier migrations.

## A. Three big new features (nothing built yet)

### A1. Reports (D10) — spec lines 1019–1229, migration "0007 reports"

- 8 reports. Free: Daily, Monthly, Expense, Real profit. Pro: Profit & Loss, Bank-ready, Product, Year-end.
- Reports hub page, one report page, print layout, "Recent reports" list.
- PDF download (free for the 4 free reports), made with headless Chromium (`puppeteer-core` + `@sparticuz/chromium-min`) so Sinhala and Tamil letters join correctly. Needs the Chromium pack hosted somewhere (`CHROMIUM_PACK_URL`).
- Excel download (Pro) with ExcelJS; totals are formulas.
- Share (WhatsApp, Web Share API), Print.
- Bank-ready report: QR code + 10-letter check code, public page `/verify/[code]` (no login, not indexed), owner can switch the code off, valid 90 days.
- Settings → Report details (logo for Pro, owner name, address, phone, registration number, "Include notes", tax-year start month).
- Monthly report by email (Pro): Vercel Cron job + `CRON_SECRET` + an email sender.
- Database: `categories.pnl_line`, `businesses.year_start_month`, `businesses.report_details`, functions `report_summary`, `report_by_category`, `report_by_period`, `report_products`, `verify_report`, `admin_report_counts`; tables `report_exports`, `report_schedules`; Storage bucket `logos`.
- Test case that must match exactly: sample month → income 650,000, gross profit 200,000, cash profit 110,000, real profit 72,000.
- 10 new feature switches: `report_daily`, `report_monthly`, `report_expenses`, `report_real_profit`, `report_pnl`, `report_bank`, `report_products`, `report_year_end`, `report_excel`, `report_email`. The existing `pdf_reports` switch becomes **free and locked free** (today it is Pro in migration 0006).
- Role rules: Owner all; Viewer view + download; Staff gets 404; Admin sees only counts per kind.
- Our current monthly summary page must start using `report_summary()` so the summary and the reports show the same numbers.

### A2. Stock (D11) — spec lines 1230–1436, migration "0008 stock"

- Stock count per product, **batches** (each load keeps its own cost and price), oldest batch sold first, **open a pack** (1 bag = 50 kg loose), adjust (damaged, expired, lost, own use, found), stock count, undo sale, correction lines (nothing is ever deleted), suppliers + supplier payments, stock history with filters and Excel/CSV export.
- Screens: Stock list, Product stock (Batches / History / Details), Stock in, Stock count, Suppliers, Stock history, Settings → Stock, Home cards ("3 items low", "2 batches expire", "Rs 302,000 owed").
- Step 2 (Pro, later): 8 stock reports, alerts, To-buy list, stock count report.
- Database: new tables `suppliers`, `stock_batches`, `stock_movements`, `supplier_payments`; `businesses.stock_settings` (+ defaults per business type); product columns `track_stock`, `pack_size`, `loose_unit`, `loose_price_cents`, `low_stock_level`; functions `stock_guard`, `stock_in`, `record_sale`, `open_pack`, `adjust_stock`, `count_stock`, `undo_sale`, `correct_movement`, `pay_supplier`, `stock_levels`, `stock_on_hand`, `batch_profit`, `slow_moving`, `expiring_batches`, `supplier_balances`; a trigger that protects stock-linked entries; `report_summary` and the other report functions are replaced so profit uses the cost of goods sold.
- 2 new switches: `stock`, `stock_reports` (both Pro). `supplier_book` stays free.
- Staff see quantities and prices, never costs. Stock is a Pro feature (14-day trial).
- Test case that must match exactly (urea example): 5 kg sale 1,200 with cost 1,072; 12 bags 134,700 with cost 129,540; batch profit 3,548 and 1,740; December gross profit 5,288; supplier owed 302,000.
- Error messages table (10 codes) in every language, 8 help pages, first-time 3-step tour.

### A3. Five new calculator tools (A4.3, D1.1) — spec lines 126–179 and 687–711, migration "0006"

- **Price slider** on the Margin and Selling price pages (markup 0–200%). Test: cost 85, slider 30% → price 110.50, profit 25.50, margin 23.1%.
- **Discount check** — new page `/discount-calculator` + a link on the Margin page. Test: cost 85, price 110, 10% off → price 99, profit 14, margin 14.1%, sell 78.6% more to keep the profit.
- **Margin + VAT** — new page `/margin-vat-calculator`. Test: cost 85, price 118 incl. 18% → net 100, VAT 18, profit 15, margin 15%.
- **Low-margin alert** — red "Loss" / amber "Low" badge on Products, one card on Home, limit in Settings (default 10%); needs `businesses.low_margin_pct` and `low_margin_products()`.
- **Templates by business type** — "What do you sell?" picker on the profit calculator; table `calculator_templates` (8 types), admin edits it in Admin → Content.
- 5 new switches: `price_slider`, `discount_check`, `margin_vat`, `low_margin_alert`, `business_templates`. A switched-off tool shows no link, no page (404) and no sitemap entry.
- New functions in `lib/calc.ts`: `discountImpact`, `addVat`, `removeVat`, `marginWithVat`, `marginAlert`, and period helpers `monthOf`, `previousMonth`, `lastFullMonths`, `taxYearOf`, `yearLabel`, `changePct`. Each new page needs its own guide, worked example, FAQ and SEO data in 3 languages. A tools search box appears once there are more than 8 calculators.

## B. Changes to things that are already built

1. **Business types: 5 → 13** (C1.7, D11). Now: General shop, Grocery, Fertilizer / agro, Pharmacy, Hardware, Clothes, Restaurant, Bakery, Home business, Salon / service, Transport, Other. We have only shop, home, transport, service, other (`src/lib/business/business-types.ts`, database check in migration 0005). Needs a database change, the welcome and account forms, category templates (Stock → shop, home, grocery, agro, pharmacy, hardware, clothes; Ingredients → home, bakery, restaurant; Service income → service, transport, salon), stock defaults per type, and en/si/ta names.
2. **Products form (D8):** units grow from 11 to 17 (add bag, sack, can, roll, carton, tray). With Stock on: pack size, loose unit, loose price, low-stock level. (The barcode field already exists.)
3. **Categories (D9):** each category gets a P&L line (the owner can move their own); reorder by dragging (we have up/down arrows); most-used categories can come first automatically.
4. **Navigation (C1):** phone tabs become Home · Add · Summary · Stock · Menu; laptop sidebar adds Reports, Stock, Suppliers (Stock and Suppliers only when Stock is on). Viewer gets Summary · Entries · Reports. Staff get 404 on reports. `lib/roles.ts` and the routes table need the new paths.
5. **Plans text (D5):** Free now says "4 reports with PDF"; Pro lists the Pro reports and stock. The seeded plan descriptions and the pricing page (not built yet) must say this.
6. **Admin:** dashboard shows report counts (`admin_report_counts`); Features page lists the 17 new switches (still not built, see requirements-status).
7. **Settings:** new pages Report details, Stock, and a low-margin limit.
8. **Home (Owner):** low-margin card, low stock, expiring batches, supplier owed.
9. **Add entry:** when a product tracks stock, a sale picks pack or loose, oldest batch first, and can be undone only with Undo sale.
10. **Calculator look (E6):** a "How we calculated this" line with the user's own numbers; on phones a slim result bar stays at the bottom while typing; 300 ms count-up of the result (off when "reduce motion" is on); quick chips (+5%, +10%, −10% discount); 40 px bold result. None of this exists yet.
11. **Analytics events:** `report_viewed`, `report_downloaded` (kind and format only), `stock_in`, `stock_sale`, `pack_opened`, `stock_counted` (never amounts).
12. **Environment variables:** `CHROMIUM_PACK_URL`, `CRON_SECRET`. New packages: `puppeteer-core`, `@sparticuz/chromium-min`, `exceljs`. PDF route needs `maxDuration = 60`. New route files: `api/reports/[kind]/pdf`, `api/reports/[kind]/xlsx`, `api/cron/reports`.

## C. Decisions only you can make

1. **Email + password sign-in?** The document leaves it open (suggested default: no, stay passwordless). Not built either way.
2. **Should a quantity-only stock count (no batches) be free?** Loyverse gives basic stock free; D11 puts all stock in Pro. Decide before Phase 3.
3. **Figma route A (build from the 32-screen canvas) or B (design in Figma first)?** E8. The canvas link is https://claude.ai/artifact/9E1oNgKYkvjdK2TFXkS7zh — I did not open it yet.
4. Loyverse, Square and Shopify prices in A4.4 were checked on 6 Dec 2026; check again before launch.

## D. What I can not finish alone

- Native-speaker review of every new Sinhala and Tamil text, and of the Sinhala/Tamil PDFs.
- A real email sender (needed for the monthly report email, as before).
- Hosting the Chromium pack for PDFs and checking that PDF creation fits Vercel's limits on your plan (the document wants a 12-month PDF in under 10 seconds and under 1 MB).

## E. Suggested order (each step tested on its own, then pushed to the database only after tests pass)

1. **New calculator tools** (A3): small, free, good for Google traffic. Migration 0013.
2. **Business types 13** and category templates (B1).
3. **Reports step 1:** the 4 free reports, screens, print layout, PDF. Migration 0014 (part).
4. **Reports step 2:** Pro reports, Excel, bank check page, report details, email.
5. **Stock step 1:** migration 0015, stock in, selling, open pack, history, suppliers.
6. **Stock step 2:** stock reports, alerts.
7. The older open items from [requirements-status.md](requirements-status.md) (login, security headers, dashboards, feature switch screens, pricing pages) stay on the list; the switch screens (Admin → Features) should come before the new feature work, because every new feature starts switched off.
