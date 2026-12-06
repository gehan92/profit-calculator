-- =============================================================================
-- 0013: five new calculator tools (spec D1.1; the document calls this "0006")
--
--   * businesses.low_margin_pct   each shop's own limit for the "Low" badge (default 10%)
--   * low_margin_products(shop)   products at a loss or under that limit
--   * calculator_templates        "What do you sell?" cost rows, edited by the admin
--   * 5 feature switches          added Off; the admin turns each one on
--
-- Already done in our migration 0005 (so not repeated here): the 11 language codes.
-- Adapted from the document's SQL: our products have a `kind`/`archived` column and
-- the row-level rules use my_role() like the rest of the project.
-- =============================================================================


-- ===== LOW-MARGIN ALERT: each shop sets its own limit =========================
alter table businesses
  add column low_margin_pct numeric(5, 2) not null default 10
    check (low_margin_pct >= 0 and low_margin_pct < 100);

-- Products at a loss or under the shop's limit, worst first.
-- Runs as the caller (security invoker), so row-level security shows only
-- members of that shop; Staff can read products, but they never see costs in
-- the app, so the app only calls this for the Owner and Viewer.
create function low_margin_products(b uuid)
returns table (id uuid, name text, margin_pct numeric, level text)
language sql stable security invoker set search_path = public as $$
  select p.id,
         p.name,
         round((p.price_cents - p.cost_cents) * 100.0 / p.price_cents, 1),
         case when p.price_cents < p.cost_cents then 'loss' else 'low' end
    from products p
    join businesses s on s.id = p.business_id
   where p.business_id = b
     and not p.archived
     and p.price_cents > 0
     and (p.price_cents - p.cost_cents) * 100.0 / p.price_cents < s.low_margin_pct
   order by (p.price_cents - p.cost_cents) * 100.0 / p.price_cents, p.name;
$$;

revoke all on function low_margin_products(uuid) from public, anon;
grant execute on function low_margin_products(uuid) to authenticated;


-- ===== TEMPLATES BY BUSINESS TYPE (the admin can edit them) ===================
-- The cost rows a calculator starts with. A row is a translation key; amounts
-- stay empty (no made-up numbers).
create table calculator_templates (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),   -- 'grocery'
  calculator text not null default 'profit'
    check (calculator in ('profit', 'margin', 'price', 'breakeven')),
  cost_rows  text[] not null check (cardinality(cost_rows) between 1 and 12),
  sort       int not null default 100,
  active     boolean not null default true,
  updated_at timestamptz not null default now()
);
comment on table calculator_templates is 'Cost rows the profit calculator starts with for each kind of business (Admin → Content).';

alter table calculator_templates enable row level security;

-- Everyone (also visitors with no login) reads the active ones.
create policy templates_read on calculator_templates
  for select using (active or is_admin());
create policy templates_write on calculator_templates
  for all using (is_admin()) with check (is_admin());

insert into calculator_templates (key, cost_rows, sort) values
  ('grocery',       '{stock,rent,electricity,salary,transport,wastage}', 1),
  ('bakery',        '{ingredients,gas,packaging,electricity,transport}', 2),
  ('restaurant',    '{ingredients,gas,salary,rent,electricity,water}',   3),
  ('salon',         '{products_used,rent,salary,electricity,water}',     4),
  ('hardware',      '{stock,rent,salary,transport,electricity}',         5),
  ('tailoring',     '{cloth,thread_buttons,electricity,rent}',           6),
  ('three_wheeler', '{fuel,repairs,insurance,lease}',                    7),
  ('online_seller', '{stock,delivery,packaging,ads,payment_fees}',       8);


-- ===== NEW FEATURE SWITCHES (added Off; the admin turns them on) ==============
-- The four tools that are free for ever can never be moved to Pro (locked_free).
insert into feature_flags (key, name, description, category, min_plan, locked_free) values
  ('price_slider',       'Price slider',       'Slide the markup on the Margin and Selling price pages.', 'calculators', 'free', true),
  ('discount_check',     'Discount check',     'The /discount-calculator page: what a discount does to the profit.', 'calculators', 'free', true),
  ('margin_vat',         'Margin + VAT',       'The /margin-vat-calculator page: margin when VAT is involved.', 'calculators', 'free', true),
  ('low_margin_alert',   'Low-margin alert',   'A red Loss or amber Low badge on products, and one card on Home.', 'money', 'free', false),
  ('business_templates', 'Business templates', '"What do you sell?" picker on the profit calculator.', 'calculators', 'free', true);
