-- ============================================================================
-- 0015 — Reports (spec D10; the document calls this migration "0007 reports")
--
--   * every money category belongs to one Profit & Loss line (`pnl_line`);
--   * shops get a tax-year start month (Sri Lanka: April) and the details the
--     owner chooses to print on a report;
--   * the report functions: totals, money by category, per day or month,
--     sales per product. They run as the person who calls them, so Row Level
--     Security applies, and they answer nothing to Staff (Staff have no reports);
--   * `report_exports`: one row per report made (the report ID, "Recent
--     reports", and the totals behind a bank check code), `verify_report()` for
--     the public check page, `admin_report_counts()` (counts only, never content);
--   * `report_schedules` for the monthly email (Pro);
--   * the 10 report switches (added Off) and `pdf_reports` becomes free.
--
-- Cash basis: profit counts money when it is received or paid. Stock-aware cost
-- of sales comes with the stock migration, which replaces `report_summary`.
-- The logo's Storage bucket is made with the Pro reports, not here.
-- ============================================================================

-- ===== LANGUAGE CODES ========================================================
-- The same list the profile and shop tables already use (migration 0005).
create function is_supported_locale(code text) returns boolean
language sql immutable as $$
  select code in ('en', 'en-GB', 'si', 'ta', 'hi', 'zh', 'es', 'fr', 'de', 'ru', 'uk');
$$;

-- ===== P&L LINE for every money category =====================================
-- sales | other_income | cost_of_sales | operating | owner (the owner's drawings)
alter table categories add column pnl_line text
  check (pnl_line in ('sales', 'other_income', 'cost_of_sales', 'operating', 'owner'));

update categories set pnl_line = case
    when type = 'income' and key = 'other_income' then 'other_income'
    when type = 'income'                          then 'sales'
    when key in ('stock', 'ingredients', 'fuel')  then 'cost_of_sales'
    when key in ('family_use', 'owner_salary')    then 'owner'
    else 'operating' end
  where type in ('income', 'expense');

-- A new category gets a sensible line; the owner can change it (Settings → Categories).
create function default_pnl_line() returns trigger
language plpgsql as $$
begin
  if new.type = 'product' then
    new.pnl_line := null;
  elsif new.pnl_line is null then
    new.pnl_line := case new.type when 'income' then 'sales' else 'operating' end;
  end if;
  return new;
end $$;

create trigger categories_pnl_line
  before insert or update of type, pnl_line on categories
  for each row execute function default_pnl_line();

-- Money-in categories sit on an income line, money-out ones on a cost line, so the
-- totals can never lose an entry; product categories have no line.
alter table categories add constraint categories_pnl_line_matches_type check (
  case type
    when 'product' then pnl_line is null
    when 'income'  then pnl_line in ('sales', 'other_income')
    else                pnl_line in ('cost_of_sales', 'operating', 'owner')
  end
);

-- New shops copy the P&L line with the default categories (replaces the 0007 version).
create or replace function seed_business_categories(b uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  bt text;
begin
  -- A shop that has not chosen a business type yet is treated as a "shop".
  select coalesce(business_type, 'shop') into bt from businesses where id = b;

  insert into categories (business_id, type, key, icon, color, counts_as, pnl_line, sort)
  select b, t.type, t.key, t.icon, t.color, t.counts_as, t.pnl_line, t.sort
  from categories t
  where t.business_id is null and not t.archived
    and (t.business_types is null or bt = any (t.business_types))
  on conflict do nothing;
end $$;

-- ===== TAX / FINANCIAL YEAR (Sri Lanka: 1 April to 31 March) ================
alter table businesses add column year_start_month smallint not null default 1
  check (year_start_month between 1 and 12);
update businesses set year_start_month = 4 where currency = 'LKR';

-- A new Sri Lankan shop starts its year in April; the owner can change it.
create function default_year_start_month() returns trigger
language plpgsql as $$
begin
  if new.currency = 'LKR' and new.year_start_month = 1 then
    new.year_start_month := 4;
  end if;
  return new;
end $$;
create trigger businesses_year_start_month
  before insert on businesses
  for each row execute function default_year_start_month();

-- ===== REPORT DETAILS the owner chooses to print =============================
-- report_details keys: owner_name, address, phone, registration_no, include_notes (true/false).
-- Nothing is printed that the owner did not type in. The logo (Pro) is a file in
-- the private Storage bucket "logos"; `logo_path` is its path.
alter table businesses
  add column logo_path text,
  add column report_details jsonb not null default '{}'
    check (jsonb_typeof(report_details) = 'object');

-- ===== REPORT DATA (run as the caller: RLS decides what they see) ============
-- Owner and Viewer only; for anybody else every function answers nothing.

-- Totals for a period. An entry with no category counts as sales / operating.
--   cash profit = income - costs except hidden costs;  real profit = income - all costs
create function report_summary(b uuid, d1 date, d2 date)
returns table (
  sales bigint, other_income bigint, income bigint,
  cost_of_sales bigint, operating bigint, owner_costs bigint,
  hidden_costs bigint, gross_profit bigint, cash_profit bigint,
  real_profit bigint, entries int, days_recorded int
)
language sql stable as $$
  with x as (
    select e.type,
           e.amount_cents a,
           e.entry_date,
           coalesce(c.pnl_line, case e.type when 'income' then 'sales' else 'operating' end) line,
           coalesce(c.counts_as, 'normal') counts_as
    from entries e
    left join categories c on c.id = e.category_id
    where e.business_id = b and e.entry_date between d1 and d2
  ),
  t as (
    select
      coalesce(sum(a) filter (where line = 'sales'), 0)::bigint                                   s,
      coalesce(sum(a) filter (where line = 'other_income'), 0)::bigint                            oi,
      coalesce(sum(a) filter (where line = 'cost_of_sales'), 0)::bigint                           cos,
      coalesce(sum(a) filter (where type = 'expense' and line = 'operating'), 0)::bigint          op,
      coalesce(sum(a) filter (where line = 'owner'), 0)::bigint                                   own,
      coalesce(sum(a) filter (where type = 'expense' and counts_as = 'hidden_cost'), 0)::bigint   hid,
      count(*)::int                                                                               n,
      count(distinct entry_date)::int                                                             days
    from x
  )
  select s, oi, s + oi, cos, op, own, hid,
         s + oi - cos,                      -- gross profit
         s + oi - (cos + op + own - hid),   -- cash profit (before hidden costs)
         s + oi - (cos + op + own),         -- real profit (after everything)
         n, days
  from t
  where my_role(b) in ('owner', 'viewer');
$$;

-- Money by category, with each category's share of its side (income or expense).
create function report_by_category(b uuid, d1 date, d2 date)
returns table (
  type text, category_id uuid, key text, name text,
  pnl_line text, counts_as text, total bigint, share numeric
)
language sql stable as $$
  with x as (
    select e.type::text type, c.id, coalesce(c.key, e.category) key, c.name,
           c.pnl_line, c.counts_as, sum(e.amount_cents)::bigint total
    from entries e
    left join categories c on c.id = e.category_id
    where e.business_id = b and e.entry_date between d1 and d2
      and my_role(b) in ('owner', 'viewer')
    group by 1, 2, 3, 4, 5, 6
  )
  select type, id, key, name, pnl_line, coalesce(counts_as, 'normal'), total,
         round(total * 100.0 / nullif(sum(total) over (partition by type), 0), 1)
  from x
  order by type, total desc;
$$;

-- Income, expenses and profit per day or month. Empty periods show 0, so the
-- reader sees the gaps. "expenses" is every cost and "profit" is income - expenses
-- (the real profit); "hidden_costs" says how much of the expenses were hidden
-- costs, so the cash profit of the period is profit + hidden_costs.
create function report_by_period(b uuid, d1 date, d2 date, grain text default 'day')
returns table (period date, income bigint, expenses bigint, profit bigint, hidden_costs bigint, days_recorded int)
language plpgsql stable as $$
begin
  if grain not in ('day', 'month') then raise exception 'bad_grain'; end if;
  if d2 < d1 then raise exception 'bad_period'; end if;
  if grain = 'day' and d2 - d1 > 400 then raise exception 'period_too_long'; end if;
  if grain = 'month' and d2 - d1 > 3700 then raise exception 'period_too_long'; end if;

  return query
  with p as (
    select g::date period
    from generate_series(date_trunc(grain, d1::timestamp),
                         date_trunc(grain, d2::timestamp),
                         ('1 ' || grain)::interval) g
  ),
  e as (
    select date_trunc(grain, en.entry_date::timestamp)::date period, en.type, en.amount_cents, en.entry_date,
           coalesce(c.counts_as, 'normal') counts_as
    from entries en
    left join categories c on c.id = en.category_id
    where en.business_id = b and en.entry_date between d1 and d2
      and my_role(b) in ('owner', 'viewer')
  )
  select p.period,
         coalesce(sum(e.amount_cents) filter (where e.type = 'income'), 0)::bigint,
         coalesce(sum(e.amount_cents) filter (where e.type = 'expense'), 0)::bigint,
         (coalesce(sum(e.amount_cents) filter (where e.type = 'income'), 0)
          - coalesce(sum(e.amount_cents) filter (where e.type = 'expense'), 0))::bigint,
         coalesce(sum(e.amount_cents) filter (where e.type = 'expense' and e.counts_as = 'hidden_cost'), 0)::bigint,
         count(distinct e.entry_date)::int
  from p
  left join e on e.period = p.period
  where my_role(b) in ('owner', 'viewer')
  group by p.period
  order by p.period;
end $$;

-- Sales per product. Cost is estimated from the product's current cost price.
create function report_products(b uuid, d1 date, d2 date)
returns table (
  product_id uuid, name text, kind text, company_name text,
  qty numeric, sales bigint, est_cost bigint, profit bigint, margin_pct numeric
)
language sql stable as $$
  select p.id, p.name, p.kind, p.company_name,
         sum(coalesce(e.quantity, 1)),
         sum(e.amount_cents)::bigint,
         round(sum(coalesce(e.quantity, 1) * p.cost_cents))::bigint,
         (sum(e.amount_cents) - round(sum(coalesce(e.quantity, 1) * p.cost_cents)))::bigint,
         round((sum(e.amount_cents) - sum(coalesce(e.quantity, 1) * p.cost_cents)) * 100.0
               / nullif(sum(e.amount_cents), 0), 1)
  from entries e
  join products p on p.id = e.product_id
  where e.business_id = b and e.type = 'income'
    and e.entry_date between d1 and d2
    and my_role(b) in ('owner', 'viewer')
  group by p.id, p.name, p.kind, p.company_name
  order by 8 desc;
$$;

revoke all on function report_summary(uuid, date, date) from public, anon;
revoke all on function report_by_category(uuid, date, date) from public, anon;
revoke all on function report_by_period(uuid, date, date, text) from public, anon;
revoke all on function report_products(uuid, date, date) from public, anon;
grant execute on function report_summary(uuid, date, date) to authenticated;
grant execute on function report_by_category(uuid, date, date) to authenticated;
grant execute on function report_by_period(uuid, date, date, text) to authenticated;
grant execute on function report_products(uuid, date, date) to authenticated;

-- ===== REPORTS MADE (the report ID, recent reports, bank checks) =============
create table report_exports (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  kind         text not null check (kind in
                 ('daily', 'monthly', 'expenses', 'real_profit', 'pnl', 'bank', 'products', 'year_end')),
  period_start date not null,
  period_end   date not null check (period_end >= period_start),
  format       text not null check (format in ('pdf', 'xlsx', 'share', 'print')),
  language     text not null check (is_supported_locale(language)),
  verify_code  text unique check (verify_code ~ '^[A-Z2-7]{10}$'),
  summary      jsonb,           -- only the totals printed on the report
  expires_at   timestamptz,
  revoked      boolean not null default false,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (verify_code is null or (summary is not null and expires_at is not null))
);
create index report_exports_business on report_exports (business_id, created_at);

alter table report_exports enable row level security;

create policy reports_read on report_exports for select
  using (my_role(business_id) in ('owner', 'viewer'));
create policy reports_insert on report_exports for insert
  with check (my_role(business_id) in ('owner', 'viewer') and created_by = auth.uid() and is_active());
-- Only the owner may switch a bank check code off, and nothing else can be changed.
create policy reports_revoke on report_exports for update
  using (my_role(business_id) = 'owner')
  with check (my_role(business_id) = 'owner');
revoke update on report_exports from anon, authenticated;
grant update (revoked) on report_exports to authenticated;

-- A bank check code (10 letters) is looked up here by anyone, no login. A switched-off
-- or expired code answers its state and no numbers.
create function verify_report(p_code text)
returns table (
  status text, shop text, kind text, period_start date, period_end date,
  made_at timestamptz, summary jsonb
)
language sql stable security definer set search_path = public as $$
  select case when r.revoked then 'revoked'
              when r.expires_at < now() then 'expired'
              else 'valid' end,
         b.name, r.kind, r.period_start, r.period_end, r.created_at,
         case when r.revoked or r.expires_at < now() then null else r.summary end
  from report_exports r
  join businesses b on b.id = r.business_id
  where r.verify_code = upper(p_code);
$$;
revoke all on function verify_report(text) from public;
grant execute on function verify_report(text) to anon, authenticated;

-- Admin: how many reports were made, by kind (counts only, never content).
create function admin_report_counts(days int default 30)
returns table (kind text, made bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return query
    select r.kind, count(*)
    from report_exports r
    where r.created_at > now() - make_interval(days => days)
    group by r.kind
    order by 2 desc;
end $$;
revoke all on function admin_report_counts(int) from public, anon;
grant execute on function admin_report_counts(int) to authenticated;

-- ===== MONTHLY REPORT BY EMAIL (Pro) =========================================
create table report_schedules (
  business_id  uuid not null references businesses (id) on delete cascade,
  kind         text not null check (kind in ('monthly', 'pnl')),
  send_day     smallint not null default 1 check (send_day between 1 and 28),
  language     text not null default 'en' check (is_supported_locale(language)),
  active       boolean not null default true,
  last_sent_at timestamptz,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (business_id, kind)
);

alter table report_schedules enable row level security;
create policy schedules_owner on report_schedules for all
  using (my_role(business_id) = 'owner')
  with check (my_role(business_id) = 'owner' and created_by = auth.uid());

-- ===== FEATURE SWITCHES (added Off; the admin turns them on) =================
-- PDF download of the free reports is free for ever (free limits only go up).
update feature_flags
   set name = 'PDF download of reports', min_plan = 'free', locked_free = true,
       description = 'Download a report as a PDF.'
 where key = 'pdf_reports';

insert into feature_flags (key, name, description, category, min_plan, locked_free) values
  ('report_daily',       'Daily report',              'How did today go?',                                   'reports', 'free', true),
  ('report_monthly',     'Monthly report',            'Did I make money this month?',                        'reports', 'free', true),
  ('report_expenses',    'Expense report',            'Where did my money go?',                              'reports', 'free', true),
  ('report_real_profit', 'Real profit report',        'What is left after the hidden costs?',                'reports', 'free', true),
  ('report_pnl',         'Profit & Loss',             'The statement an accountant or bank reads.',          'reports', 'pro',  false),
  ('report_bank',        'Bank-ready report',         'Months of figures to support a loan application.',    'reports', 'pro',  false),
  ('report_products',    'Product report',            'Which products make money and which lose it.',        'reports', 'pro',  false),
  ('report_year_end',    'Year-end report',           'Everything the accountant needs for the tax year.',   'reports', 'pro',  false),
  ('report_excel',       'Excel download',            'Download a report as an Excel file.',                 'reports', 'pro',  false),
  ('report_email',       'Monthly report by email',   'The monthly report arrives by email.',                'reports', 'pro',  false);
