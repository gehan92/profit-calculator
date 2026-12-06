-- =============================================================================
-- 0017 — Stock, batches, open packs and suppliers (spec D11, its "migration 0008")
--
-- Stock keeps a count of every product, load by load, so profit uses the real
-- cost of what was actually sold (cost of goods sold). Every stock change is one
-- database function that saves the batch, the history row and the money entry
-- together or not at all; nobody writes to stock_batches or stock_movements
-- directly (there are no write policies).
--
-- Business types (5 -> 13) were done in 0014 and the report functions of 0015 are
-- re-made here, so this file does not repeat that part of the document's SQL.
--
-- Changes from the document's SQL (same behaviour; each one fixes a gap):
--   [+] `businesses.stock_settings` holds only what the OWNER chose. The business
--       type's defaults live in `stock_defaults()` and are merged by `stock_config()`,
--       so the owner's choice always wins AND a shop that changes its type gets the
--       new type's defaults (the document's trigger froze the first type's defaults).
--   [+] "Who did it" columns are nullable and set null when that person is deleted
--       (as 0002 did for entries); foreign keys between the new tables are not
--       RESTRICT, so deleting a whole shop (Delete account) is not blocked.
--   [+] The guard on entries lets a whole-shop delete through.
--   [+] undo_sale refuses an entry that is not a stock sale (the document's version
--       would have let Staff delete any entry of their own from today).
--   [+] Staff can sell only for today (as their entry rules say already).
--   [+] A reduction that would take a batch below zero answers not_enough_stock.
--   [+] Entries are made with the category KEY, so the 0009 trigger finds (or copies)
--       the shop's category: no function needs a category id.
--   [+] stock_in also keeps the product's cost price at the latest real cost per pack.
--   [+] A deleted stock entry (undo / correction) cannot be put back from history.
--   [+] A correction row carries the DATE of the row it fixes (the document's version used
--       today), so a mistake in an old month disappears from that month's reports instead of
--       showing up as a loss on one day and a gain on another. Its time of making is kept.
--   [+] 0010's category copy forgot the P&L line (a default category copied into a shop on
--       demand landed on "operating"); it is copied now.
-- =============================================================================


-- ===== STOCK SETTINGS: the business type's defaults, and the owner's choices ====
alter table businesses
  add column stock_settings jsonb not null default '{}'
    check (jsonb_typeof(stock_settings) = 'object');

-- Only these five switches exist, each true or false.
create function stock_settings_ok(j jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(j) = 'object'
     and (j - 'stock' - 'batches' - 'open_packs' - 'expiry' - 'staff_stock_in') = '{}'::jsonb
     and not exists (select 1 from jsonb_each(j) e where jsonb_typeof(e.value) <> 'boolean');
$$;
alter table businesses add constraint businesses_stock_settings_ok check (stock_settings_ok(stock_settings));

create function stock_defaults(bt text) returns jsonb
language sql immutable as $$
  select (case
    when bt in ('agro', 'pharmacy', 'grocery') then
      '{"stock":true,"batches":true,"open_packs":true,"expiry":true}'
    when bt = 'hardware' then
      '{"stock":true,"batches":true,"open_packs":true,"expiry":false}'
    when bt in ('shop', 'clothes') then
      '{"stock":true,"batches":true,"open_packs":false,"expiry":false}'
    when bt in ('home', 'bakery', 'restaurant') then
      '{"stock":false,"batches":false,"open_packs":true,"expiry":true}'
    else
      '{"stock":false,"batches":false,"open_packs":false,"expiry":false}'
  end)::jsonb || '{"staff_stock_in":false}'::jsonb;
$$;

-- What really applies to a shop: its type's defaults, then the owner's own choices.
create function stock_config(b uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select stock_defaults(business_type) || stock_settings
  from businesses
  where id = b and my_role(b) is not null;
$$;


-- ===== PRODUCTS: packs and loose selling =======================================
alter table products drop constraint products_unit_check;
alter table products add constraint products_unit_check
  check (unit in ('piece', 'kg', 'g', 'litre', 'ml', 'pack', 'box', 'bottle', 'dozen', 'metre', 'service',
                  'bag', 'sack', 'can', 'roll', 'carton', 'tray'));

-- unit = the unit stock is counted in (bag). pack_size = loose units in one (50 kg in a bag).
-- price_cents = the pack price, loose_price_cents = the loose price.
alter table products
  add column track_stock       boolean not null default false,
  add column pack_size         numeric(12, 3) check (pack_size > 0),
  add column loose_unit        text check (loose_unit in ('kg', 'g', 'litre', 'ml', 'piece', 'metre', 'dozen')),
  add column loose_price_cents bigint check (loose_price_cents >= 0),
  add column low_stock_level   numeric(12, 3) check (low_stock_level >= 0),
  add constraint products_pack_needs_unit check ((pack_size is null) = (loose_unit is null));


-- ===== SUPPLIERS (also the Supplier book) ======================================
create table suppliers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  phone       text check (char_length(phone) <= 20),
  notes       text check (char_length(notes) <= 200),
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index suppliers_name_unique on suppliers (business_id, lower(name));

alter table suppliers enable row level security;
create policy suppliers_read on suppliers for select
  using (my_role(business_id) is not null);
create policy suppliers_owner on suppliers for all
  using (my_role(business_id) = 'owner')
  with check (my_role(business_id) = 'owner');


-- ===== BATCHES: each load of stock, with its own cost and price ================
create table stock_batches (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references businesses (id) on delete cascade,
  product_id        uuid not null references products (id),
  received_on       date not null,
  qty_in            numeric(12, 3) not null check (qty_in > 0),
  qty_left          numeric(12, 3) not null check (qty_left >= 0),
  loose_left        numeric(12, 3) not null default 0 check (loose_left >= 0),
  unit_cost_cents   bigint not null check (unit_cost_cents >= 0),
  extra_cost_cents  bigint not null default 0 check (extra_cost_cents >= 0),
  cost_cents        bigint generated always as (unit_cost_cents + extra_cost_cents) stored,
  price_cents       bigint not null check (price_cents >= 0),
  loose_price_cents bigint check (loose_price_cents >= 0),
  expiry_date       date,
  supplier_id       uuid references suppliers (id) on delete set null,
  bill_no           text check (char_length(bill_no) <= 40),
  total_cost_cents  bigint not null check (total_cost_cents >= 0),
  paid_cents        bigint not null default 0,
  due_date          date,
  is_opening        boolean not null default false,
  cancelled         boolean not null default false,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  check (paid_cents between 0 and total_cost_cents)
);
create index stock_batches_product on stock_batches (business_id, product_id, received_on, created_at);


-- ===== THE STOCK HISTORY: one row per change, never edited or deleted ==========
-- A mistake is fixed by a correction row: same kind, opposite numbers.
create table stock_movements (
  id           bigint generated always as identity primary key,
  business_id  uuid not null references businesses (id) on delete cascade,
  product_id   uuid not null references products (id),
  batch_id     uuid not null references stock_batches (id),
  kind         text not null check (kind in ('in', 'sale', 'open', 'adjust', 'count')),
  reason       text check (reason in ('damaged', 'expired', 'lost', 'own_use', 'returned_to_supplier',
                                      'found', 'mistake', 'count_difference')),
  qty          numeric(12, 3) not null default 0,   -- change in packs or units
  loose_qty    numeric(12, 3) not null default 0,   -- change in loose units
  value_cents  bigint not null default 0,           -- change in stock value at cost
  amount_cents bigint,                              -- selling value (sales)
  entry_id     uuid references entries (id) on delete set null,
  supplier_id  uuid references suppliers (id) on delete set null,
  bill_no      text check (char_length(bill_no) <= 40),
  note         text check (char_length(note) <= 200),
  corrects_id  bigint unique references stock_movements (id),
  happened_on  date not null,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index stock_movements_find on stock_movements (business_id, happened_on, kind, product_id);
create index stock_movements_entry on stock_movements (entry_id);
create index stock_movements_batch on stock_movements (batch_id);

-- Owner and Viewer read everything; Staff read only their own rows from today.
-- Nobody writes directly: every change goes through the functions below.
alter table stock_batches   enable row level security;
alter table stock_movements enable row level security;
create policy batches_read on stock_batches for select
  using (my_role(business_id) in ('owner', 'viewer'));
create policy movements_read on stock_movements for select
  using (my_role(business_id) in ('owner', 'viewer')
         or (my_role(business_id) = 'staff' and created_by = (select auth.uid()) and happened_on = current_date));


-- ===== SUPPLIER PAYMENTS (what you paid later) =================================
create table supplier_payments (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  supplier_id  uuid not null references suppliers (id),
  amount_cents bigint not null check (amount_cents > 0),
  paid_on      date not null,
  note         text check (char_length(note) <= 200),
  entry_id     uuid,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index supplier_payments_supplier on supplier_payments (business_id, supplier_id);
alter table supplier_payments enable row level security;
create policy supplier_payments_read on supplier_payments for select
  using (my_role(business_id) in ('owner', 'viewer'));

-- Money-out entries made by stock in and supplier payments, and sales made from stock.
alter table entries
  add column stock_batch_id      uuid references stock_batches (id) on delete set null,
  add column supplier_payment_id uuid,
  add column sold_loose          boolean not null default false,
  add column from_stock          boolean not null default false;   -- a sale made by record_sale
alter table supplier_payments add constraint supplier_payments_entry_fk
  foreign key (entry_id) references entries (id) on delete cascade;
alter table entries add constraint entries_supplier_payment_fk
  foreign key (supplier_payment_id) references supplier_payments (id) on delete set null;


-- ===== HELPERS =================================================================
-- Checks every stock action: member, active, stock switched on, Pro shop, and what
-- each role may do. Returns the caller's role.
create function stock_guard(b uuid, act text) returns member_role
language plpgsql stable security definer set search_path = public as $$
declare r member_role; s jsonb; o uuid;
begin
  r := my_role(b);
  if r is null or not is_active() then raise exception 'forbidden'; end if;
  s := stock_config(b);
  select owner_id into o from businesses where id = b;
  if exists (select 1 from feature_flags where key = 'stock' and status = 'off') then raise exception 'feature_off'; end if;
  if not coalesce((s->>'stock')::boolean, false) then raise exception 'stock_off'; end if;
  if not is_pro(o) then raise exception 'pro_required'; end if;
  if act = 'view' then return r; end if;
  if r = 'viewer' then raise exception 'forbidden'; end if;
  if act = 'in' and r = 'staff' and not coalesce((s->>'staff_stock_in')::boolean, false) then raise exception 'forbidden'; end if;
  if act = 'open' and not coalesce((s->>'open_packs')::boolean, false) then raise exception 'open_packs_off'; end if;
  if act in ('adjust', 'count', 'correct') and r <> 'owner' then raise exception 'forbidden'; end if;
  return r;
end $$;

-- Opens one pack: 1 bag -> 50 kg loose, oldest batch first (or a chosen batch).
-- Used inside the functions below only.
create function open_pack_once(b uuid, p_product uuid, p_batch uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare bt stock_batches; ps numeric;
begin
  select pack_size into ps from products where id = p_product;
  if ps is null then raise exception 'no_loose_unit'; end if;
  select * into bt from stock_batches
   where business_id = b and product_id = p_product and not cancelled
     and qty_left >= 1
     and (id = p_batch or (p_batch is null and (expiry_date is null or expiry_date >= p_date)))
   order by received_on, created_at limit 1 for update;
  if not found then raise exception 'not_enough_stock'; end if;
  update stock_batches set qty_left = qty_left - 1, loose_left = loose_left + ps where id = bt.id;
  insert into stock_movements (business_id, product_id, batch_id, kind, qty, loose_qty, value_cents, happened_on)
  values (b, p_product, bt.id, 'open', -1, ps, 0, p_date);
end $$;


-- ===== STOCK IN: a new load becomes a batch ====================================
-- p_extra: labour / transport per unit ('unit') or for the whole load ('load').
-- p_paid: paid now (a money-out entry); the rest is owed to the supplier.
-- p_opening: stock already on the shelf when stock is switched on (no money, nothing owed).
create function stock_in(b uuid, p_product uuid, p_qty numeric, p_unit_cost bigint, p_price bigint,
  p_loose_price bigint default null, p_extra bigint default 0, p_extra_per text default 'unit',
  p_supplier uuid default null, p_bill text default null, p_expiry date default null,
  p_paid bigint default 0, p_due date default null, p_date date default current_date,
  p_opening boolean default false, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare pr products; extra_unit numeric; total bigint; bid uuid; s jsonb;
begin
  perform stock_guard(b, 'in');
  s := stock_config(b);
  select * into pr from products where id = p_product and business_id = b and not archived;
  if not found then raise exception 'product_not_in_shop'; end if;
  if coalesce(p_qty, 0) <= 0 then raise exception 'qty_must_be_positive'; end if;
  if p_extra_per not in ('unit', 'load') then raise exception 'bad_extra_per'; end if;
  if p_supplier is not null and not exists (select 1 from suppliers where id = p_supplier and business_id = b) then
    raise exception 'supplier_not_in_shop';
  end if;
  if not coalesce((s->>'expiry')::boolean, false) then p_expiry := null; end if;

  extra_unit := case p_extra_per when 'unit' then p_extra else p_extra / p_qty end;
  total := round(p_qty * p_unit_cost + case p_extra_per when 'unit' then p_qty * p_extra else p_extra end);
  if p_opening then p_paid := total; end if;
  if p_paid < 0 or p_paid > total then raise exception 'paid_out_of_range'; end if;
  if pr.pack_size is null then p_loose_price := null; end if;

  insert into stock_batches (business_id, product_id, received_on, qty_in, qty_left, unit_cost_cents,
    extra_cost_cents, price_cents, loose_price_cents, expiry_date, supplier_id, bill_no, total_cost_cents,
    paid_cents, due_date, is_opening)
  values (b, p_product, p_date, p_qty, p_qty, p_unit_cost, round(extra_unit), p_price, p_loose_price,
    p_expiry, p_supplier, p_bill, total, p_paid, p_due, p_opening)
  returning id into bid;

  insert into stock_movements (business_id, product_id, batch_id, kind, qty, value_cents, supplier_id,
    bill_no, note, happened_on)
  values (b, p_product, bid, 'in', p_qty, total, p_supplier, p_bill, p_note, p_date);

  if p_paid > 0 and not p_opening then
    insert into entries (business_id, type, category, amount_cents, entry_date, note, stock_batch_id)
    values (b, 'expense', 'stock', p_paid, p_date, left('Stock in: ' || pr.name, 200), bid);
  end if;

  -- The newest prices become the product's current prices (and its cost, the latest real cost per pack).
  update products
     set track_stock = true,
         price_cents = p_price,
         cost_cents = p_unit_cost + round(extra_unit),
         loose_price_cents = coalesce(p_loose_price, loose_price_cents)
   where id = p_product;
  return bid;
end $$;


-- ===== SALE: oldest batch first, exact cost, one money-in entry ================
-- p_loose = sell by kg (opens packs by itself when Open packs is on).
-- p_price = a different price agreed with the customer (per unit).
-- Expired batches are skipped unless the batch is chosen (p_batch).
create function record_sale(b uuid, p_product uuid, p_qty numeric, p_loose boolean default false,
  p_date date default current_date, p_batch uuid default null, p_price bigint default null,
  p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare pr products; s jsonb; r member_role; need numeric := p_qty; bt stock_batches;
  take numeric; unit_cost numeric; unit_price bigint; amt bigint := 0;
  eid uuid; moves jsonb := '[]'; have numeric;
begin
  r := stock_guard(b, 'sale');
  if r = 'staff' and p_date is distinct from current_date then raise exception 'forbidden'; end if;
  select * into pr from products where id = p_product and business_id = b and not archived;
  if not found then raise exception 'product_not_in_shop'; end if;
  if coalesce(p_qty, 0) <= 0 then raise exception 'qty_must_be_positive'; end if;
  if p_loose and pr.pack_size is null then raise exception 'no_loose_unit'; end if;
  s := stock_config(b);

  if p_loose then
    loop
      select coalesce(sum(loose_left), 0) into have from stock_batches
       where business_id = b and product_id = p_product and not cancelled
         and (id = p_batch or (p_batch is null and (expiry_date is null or expiry_date >= p_date)));
      exit when have >= p_qty;
      if not coalesce((s->>'open_packs')::boolean, false) then raise exception 'not_enough_stock'; end if;
      perform open_pack_once(b, p_product, p_batch, p_date);
    end loop;
  end if;

  for bt in
    select * from stock_batches
     where business_id = b and product_id = p_product and not cancelled
       and (id = p_batch or (p_batch is null and (expiry_date is null or expiry_date >= p_date)))
       and (case when p_loose then loose_left else qty_left end) > 0
     order by received_on, created_at for update
  loop
    exit when need <= 0;
    take := least(need, case when p_loose then bt.loose_left else bt.qty_left end);
    unit_cost := case when p_loose then bt.cost_cents / pr.pack_size else bt.cost_cents end;
    unit_price := coalesce(p_price, case when p_loose then coalesce(bt.loose_price_cents, pr.loose_price_cents)
                                         else bt.price_cents end);
    if unit_price is null then raise exception 'no_price'; end if;
    if p_loose then
      update stock_batches set loose_left = loose_left - take where id = bt.id;
    else
      update stock_batches set qty_left = qty_left - take where id = bt.id;
    end if;
    amt := amt + round(take * unit_price);
    moves := moves || jsonb_build_object('batch', bt.id, 'take', take,
      'value', round(take * unit_cost), 'amount', round(take * unit_price));
    need := need - take;
  end loop;
  if need > 0 then raise exception 'not_enough_stock'; end if;
  if amt <= 0 then raise exception 'no_price'; end if;

  insert into entries (business_id, type, category, amount_cents, entry_date, note, product_id, quantity, sold_loose, from_stock)
  values (b, 'income', 'sales', amt, p_date, p_note, p_product, p_qty, p_loose, true)
  returning id into eid;

  insert into stock_movements (business_id, product_id, batch_id, kind, qty, loose_qty, value_cents,
    amount_cents, entry_id, note, happened_on)
  select b, p_product, (m->>'batch')::uuid, 'sale',
         case when p_loose then 0 else -(m->>'take')::numeric end,
         case when p_loose then -(m->>'take')::numeric else 0 end,
         -(m->>'value')::bigint, (m->>'amount')::bigint, eid, p_note, p_date
    from jsonb_array_elements(moves) m;
  return eid;
end $$;


-- ===== OPEN PACKS by hand ======================================================
create function open_pack(b uuid, p_product uuid, p_count int default 1, p_batch uuid default null,
  p_date date default current_date)
returns void
language plpgsql security definer set search_path = public as $$
declare r member_role;
begin
  r := stock_guard(b, 'open');
  if r = 'staff' and p_date is distinct from current_date then raise exception 'forbidden'; end if;
  if p_count < 1 then raise exception 'qty_must_be_positive'; end if;
  if not exists (select 1 from products where id = p_product and business_id = b) then
    raise exception 'product_not_in_shop';
  end if;
  for i in 1..p_count loop
    perform open_pack_once(b, p_product, p_batch, p_date);
  end loop;
end $$;


-- ===== ADJUST: damaged, expired, lost, own use, returned, found, mistake =======
-- p_qty / p_loose are the CHANGE (negative lowers stock).
create function adjust_stock(b uuid, p_batch uuid, p_qty numeric, p_loose numeric, p_reason text,
  p_date date default current_date, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare bt stock_batches; ps numeric;
begin
  perform stock_guard(b, 'adjust');
  select * into bt from stock_batches where id = p_batch and business_id = b and not cancelled for update;
  if not found then raise exception 'batch_not_in_shop'; end if;
  select pack_size into ps from products where id = bt.product_id;
  if p_reason not in ('damaged', 'expired', 'lost', 'own_use', 'returned_to_supplier', 'found', 'mistake') then
    raise exception 'bad_reason';
  end if;
  if coalesce(p_qty, 0) = 0 and coalesce(p_loose, 0) = 0 then raise exception 'qty_must_be_positive'; end if;
  if p_reason not in ('found', 'mistake') and (coalesce(p_qty, 0) > 0 or coalesce(p_loose, 0) > 0) then
    raise exception 'loss_must_reduce_stock';
  end if;
  begin
    update stock_batches
       set qty_left = qty_left + coalesce(p_qty, 0), loose_left = loose_left + coalesce(p_loose, 0)
     where id = bt.id;
  exception when check_violation then
    raise exception 'not_enough_stock';
  end;
  insert into stock_movements (business_id, product_id, batch_id, kind, reason, qty, loose_qty, value_cents,
    note, happened_on)
  values (b, bt.product_id, bt.id, 'adjust', p_reason, coalesce(p_qty, 0), coalesce(p_loose, 0),
    round(coalesce(p_qty, 0) * bt.cost_cents + coalesce(p_loose, 0) * bt.cost_cents / coalesce(ps, 1)),
    p_note, p_date);
end $$;


-- ===== STOCK COUNT: what is really on the shelf ================================
-- Returns the difference (counted minus system), in packs and loose units.
create function count_stock(b uuid, p_batch uuid, p_counted numeric, p_counted_loose numeric default null,
  p_date date default current_date, p_note text default null)
returns table (qty_diff numeric, loose_diff numeric)
language plpgsql security definer set search_path = public as $$
declare bt stock_batches; ps numeric; dq numeric; dl numeric;
begin
  perform stock_guard(b, 'count');
  select * into bt from stock_batches where id = p_batch and business_id = b and not cancelled for update;
  if not found then raise exception 'batch_not_in_shop'; end if;
  if p_counted is null or p_counted < 0 or coalesce(p_counted_loose, 0) < 0 then
    raise exception 'qty_must_be_positive';
  end if;
  select pack_size into ps from products where id = bt.product_id;
  dq := p_counted - bt.qty_left;
  dl := coalesce(p_counted_loose, bt.loose_left) - bt.loose_left;
  update stock_batches set qty_left = p_counted, loose_left = coalesce(p_counted_loose, loose_left)
   where id = bt.id;
  insert into stock_movements (business_id, product_id, batch_id, kind, reason, qty, loose_qty, value_cents,
    note, happened_on)
  values (b, bt.product_id, bt.id, 'count', 'count_difference', dq, dl,
    round(dq * bt.cost_cents + dl * bt.cost_cents / coalesce(ps, 1)), p_note, p_date);
  return query select dq, dl;
end $$;


-- ===== UNDO A SALE: stock goes back, the money-in entry is removed =============
-- Owner: any sale. Staff: only their own sale from today. The removed entry stays in entry history.
create function undo_sale(b uuid, p_entry uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r member_role; e entries; m stock_movements; found_any boolean := false;
begin
  r := stock_guard(b, 'sale');
  select * into e from entries where id = p_entry and business_id = b;
  if not found then raise exception 'entry_not_in_shop'; end if;
  if r = 'staff' and not (e.created_by = auth.uid() and e.entry_date = current_date) then
    raise exception 'forbidden';
  end if;
  for m in
    select * from stock_movements s
     where s.entry_id = p_entry and s.kind = 'sale' and s.corrects_id is null
       and not exists (select 1 from stock_movements c where c.corrects_id = s.id)
  loop
    found_any := true;
    update stock_batches set qty_left = qty_left - m.qty, loose_left = loose_left - m.loose_qty where id = m.batch_id;
    insert into stock_movements (business_id, product_id, batch_id, kind, qty, loose_qty, value_cents,
      amount_cents, note, corrects_id, happened_on)
    values (b, m.product_id, m.batch_id, 'sale', -m.qty, -m.loose_qty, -m.value_cents, -m.amount_cents,
      'Sale undone', m.id, m.happened_on);
  end loop;
  if not found_any then raise exception 'not_a_stock_sale'; end if;
  delete from entries where id = p_entry;
end $$;


-- ===== CORRECT a stock in, open, adjust or count (owner) =======================
create function correct_movement(b uuid, p_id bigint, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m stock_movements;
begin
  perform stock_guard(b, 'correct');
  select * into m from stock_movements where id = p_id and business_id = b;
  if not found then raise exception 'movement_not_in_shop'; end if;
  if m.kind = 'sale' then raise exception 'use_undo_sale'; end if;
  if m.corrects_id is not null or exists (select 1 from stock_movements where corrects_id = m.id) then
    raise exception 'already_corrected';
  end if;
  begin
    update stock_batches set qty_left = qty_left - m.qty, loose_left = loose_left - m.loose_qty where id = m.batch_id;
  exception when check_violation then
    raise exception 'stock_already_used';
  end;
  insert into stock_movements (business_id, product_id, batch_id, kind, reason, qty, loose_qty, value_cents,
    note, corrects_id, happened_on)
  values (b, m.product_id, m.batch_id, m.kind, m.reason, -m.qty, -m.loose_qty, -m.value_cents,
    coalesce(p_note, 'Correction'), m.id, m.happened_on);
  if m.kind = 'in' then
    update stock_batches set cancelled = true, total_cost_cents = 0, paid_cents = 0 where id = m.batch_id;
    delete from entries where stock_batch_id = m.batch_id;
  end if;
end $$;


-- ===== PAY A SUPPLIER later (owner) ============================================
create function pay_supplier(b uuid, p_supplier uuid, p_amount bigint, p_date date default current_date,
  p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; eid uuid; sname text;
begin
  if my_role(b) is distinct from 'owner' or not is_active() then raise exception 'forbidden'; end if;
  select name into sname from suppliers where id = p_supplier and business_id = b;
  if not found then raise exception 'supplier_not_in_shop'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'qty_must_be_positive'; end if;
  insert into supplier_payments (business_id, supplier_id, amount_cents, paid_on, note)
  values (b, p_supplier, p_amount, p_date, p_note)
  returning id into pid;
  insert into entries (business_id, type, category, amount_cents, entry_date, note, supplier_payment_id)
  values (b, 'expense', 'stock', p_amount, p_date, left('Paid ' || sname, 200), pid)
  returning id into eid;
  update supplier_payments set entry_id = eid where id = pid;
  return pid;
end $$;


-- ===== PROTECT stock-linked entries ============================================
-- A sale made from stock is changed only with undo_sale, and a stock-in payment only
-- with correct_movement. A supplier payment can be deleted like any entry (the payment
-- goes with it). Deleting a whole shop (Delete account) is let through.
create function guard_stock_entries() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from businesses where id = old.business_id) then
    return old;
  end if;

  if exists (select 1 from stock_movements s
              where s.entry_id = old.id and s.kind = 'sale' and s.corrects_id is null
                and not exists (select 1 from stock_movements c where c.corrects_id = s.id)) then
    if tg_op = 'DELETE' or new.product_id is distinct from old.product_id
       or new.quantity is distinct from old.quantity
       or new.type <> old.type or new.sold_loose <> old.sold_loose then
      raise exception 'use_undo_sale';
    end if;
  end if;

  if old.stock_batch_id is not null
     and not exists (select 1 from stock_batches where id = old.stock_batch_id and cancelled) then
    raise exception 'use_stock_correction';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger entries_stock_guard before update or delete on entries
  for each row execute function guard_stock_entries();

-- An entry that came from stock cannot be put back from the history (that would add money
-- without the stock or the supplier payment behind it).
create or replace function restore_entry_from_history(p_history_id bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  h entry_history;
  r entries;
begin
  select * into h from entry_history where id = p_history_id;
  if not found or my_role(h.business_id) is distinct from 'owner' then
    raise exception 'not_allowed';
  end if;

  r := jsonb_populate_record(null::entries, h.old_row);

  if h.action = 'delete' and (r.stock_batch_id is not null or r.supplier_payment_id is not null or r.from_stock) then
    raise exception 'stock_entry_not_restorable';
  end if;

  -- A product that no longer exists cannot be pointed at again; the amount stays.
  if r.product_id is not null and not exists (select 1 from products p where p.id = r.product_id) then
    r.product_id := null;
    r.quantity := null;
  end if;

  if h.action = 'delete' then
    insert into entries select (r).*;
  else
    update entries e
       set type         = r.type,
           category     = r.category,
           category_id  = r.category_id,
           amount_cents = r.amount_cents,
           entry_date   = r.entry_date,
           note         = r.note,
           product_id   = r.product_id,
           quantity     = r.quantity
     where e.id = h.entry_id and e.business_id = h.business_id;
    if not found then
      raise exception 'entry_not_found';
    end if;
  end if;

  delete from entry_history where id = p_history_id;
  return h.entry_id;
end $$;


-- ===== WHAT STAFF SEE WHEN SELLING (quantities and prices, never costs) ========
create function stock_levels(b uuid)
returns table (product_id uuid, name text, unit text, loose_unit text, pack_size numeric, qty numeric,
  loose numeric, price_cents bigint, loose_price_cents bigint, low boolean, next_expiry date)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.unit, p.loose_unit, p.pack_size,
         coalesce(sum(s.qty_left), 0), coalesce(sum(s.loose_left), 0),
         p.price_cents, p.loose_price_cents,
         coalesce(sum(s.qty_left), 0) <= coalesce(p.low_stock_level, -1),
         min(s.expiry_date) filter (where s.qty_left > 0 or s.loose_left > 0)
    from products p
    left join stock_batches s on s.product_id = p.id and not s.cancelled
   where p.business_id = b and p.track_stock and not p.archived and my_role(b) is not null
   group by p.id
   order by p.name;
$$;

-- Stock value per product (at cost): the Stock list for Owner and Viewer.
create function stock_overview(b uuid)
returns table (product_id uuid, qty numeric, loose numeric, value_cents bigint, batches int)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(sum(s.qty_left), 0), coalesce(sum(s.loose_left), 0),
         coalesce(round(sum(s.qty_left * s.cost_cents + s.loose_left * s.cost_cents / coalesce(p.pack_size, 1))), 0)::bigint,
         count(s.id) filter (where s.qty_left > 0 or s.loose_left > 0)::int
    from products p
    left join stock_batches s on s.product_id = p.id and not s.cancelled
   where p.business_id = b and p.track_stock and not p.archived and my_role(b) in ('owner', 'viewer')
   group by p.id;
$$;


-- ===== STOCK REPORT DATA (run as the caller: Owner and Viewer) =================
-- Stock on hand on any date, worked out from the history.
create function stock_on_hand(b uuid, p_at date default current_date)
returns table (product_id uuid, name text, qty numeric, loose numeric, value_cents bigint)
language sql stable as $$
  select p.id, p.name, sum(m.qty), sum(m.loose_qty), sum(m.value_cents)::bigint
    from stock_movements m join products p on p.id = m.product_id
   where m.business_id = b and m.happened_on <= p_at and my_role(b) in ('owner', 'viewer')
   group by p.id, p.name
  having sum(m.qty) <> 0 or sum(m.loose_qty) <> 0
   order by p.name;
$$;

-- Profit made by each batch in a period.
create function batch_profit(b uuid, d1 date, d2 date)
returns table (batch_id uuid, product text, received_on date, cost_cents bigint, price_cents bigint,
  packs_sold numeric, loose_sold numeric, sales_cents bigint, cost_of_sales_cents bigint, profit_cents bigint)
language sql stable as $$
  select s.id, p.name, s.received_on, s.cost_cents, s.price_cents,
         -sum(m.qty), -sum(m.loose_qty), sum(m.amount_cents)::bigint, -sum(m.value_cents)::bigint,
         (sum(m.amount_cents) + sum(m.value_cents))::bigint
    from stock_movements m
    join stock_batches s on s.id = m.batch_id
    join products p on p.id = m.product_id
   where m.business_id = b and m.kind = 'sale' and m.happened_on between d1 and d2
     and my_role(b) in ('owner', 'viewer')
   group by s.id, p.name, s.received_on, s.cost_cents, s.price_cents
   order by s.received_on;
$$;

-- In stock but not sold for p_days days (the money stuck on the shelf).
create function slow_moving(b uuid, p_days int default 60)
returns table (product_id uuid, name text, qty numeric, loose numeric, value_cents bigint, last_sold date)
language sql stable as $$
  select p.id, p.name, sum(s.qty_left), sum(s.loose_left),
         round(sum(s.qty_left * s.cost_cents + s.loose_left * s.cost_cents / coalesce(p.pack_size, 1)))::bigint,
         (select max(happened_on) from stock_movements m
           where m.product_id = p.id and m.kind = 'sale' and m.corrects_id is null)
    from products p join stock_batches s on s.product_id = p.id
   where p.business_id = b and not s.cancelled and (s.qty_left > 0 or s.loose_left > 0)
     and my_role(b) in ('owner', 'viewer')
   group by p.id, p.name
  having coalesce((select max(happened_on) from stock_movements m
                    where m.product_id = p.id and m.kind = 'sale' and m.corrects_id is null),
                  min(s.received_on)) < current_date - p_days
   order by 5 desc;
$$;

-- Batches that expire within p_days days, or already expired.
create function expiring_batches(b uuid, p_days int default 30)
returns table (batch_id uuid, product text, expiry_date date, qty numeric, loose numeric, value_cents bigint, status text)
language sql stable as $$
  select s.id, p.name, s.expiry_date, s.qty_left, s.loose_left,
         round(s.qty_left * s.cost_cents + s.loose_left * s.cost_cents / coalesce(p.pack_size, 1))::bigint,
         case when s.expiry_date < current_date then 'expired' else 'soon' end
    from stock_batches s join products p on p.id = s.product_id
   where s.business_id = b and not s.cancelled and s.expiry_date is not null
     and (s.qty_left > 0 or s.loose_left > 0)
     and s.expiry_date <= current_date + p_days
     and my_role(b) in ('owner', 'viewer')
   order by s.expiry_date;
$$;

-- What each supplier is owed.
create function supplier_balances(b uuid)
returns table (supplier_id uuid, name text, phone text, bought_cents bigint, paid_cents bigint,
  owed_cents bigint, next_due date)
language sql stable as $$
  select sp.id, sp.name, sp.phone,
         coalesce(bt.bought, 0)::bigint,
         (coalesce(bt.paid, 0) + coalesce(pm.paid, 0))::bigint,
         (coalesce(bt.bought, 0) - coalesce(bt.paid, 0) - coalesce(pm.paid, 0))::bigint,
         bt.next_due
    from suppliers sp
    left join (select supplier_id, sum(total_cost_cents) bought, sum(paid_cents) paid,
                      min(due_date) filter (where paid_cents < total_cost_cents) next_due
                 from stock_batches
                where business_id = b and not cancelled and not is_opening
                group by supplier_id) bt on bt.supplier_id = sp.id
    left join (select supplier_id, sum(amount_cents) paid
                 from supplier_payments where business_id = b
                group by supplier_id) pm on pm.supplier_id = sp.id
   where sp.business_id = b and my_role(b) is not null
   order by 6 desc, 2;
$$;


-- ===== REPORTS NOW USE STOCK (cost of goods sold) ===============================
-- Stock-in payments and supplier payments are money out (cash), not profit items:
-- profit counts the cost of the stock actually sold, and stock losses (damaged, expired,
-- lost, own use, returned, count differences) as hidden costs. A shop without stock has
-- no stock rows, so every number is what it was before this migration.
create or replace function report_summary(b uuid, d1 date, d2 date)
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
      and e.stock_batch_id is null and e.supplier_payment_id is null
  ),
  m as (
    select coalesce(-sum(value_cents) filter (where kind = 'sale'), 0) cogs,
           coalesce(-sum(value_cents) filter (where kind in ('adjust', 'count')), 0) losses
    from stock_movements
    where business_id = b and happened_on between d1 and d2
  ),
  t as (
    select
      coalesce(sum(a) filter (where line = 'sales'), 0)::bigint                                   s,
      coalesce(sum(a) filter (where line = 'other_income'), 0)::bigint                            oi,
      (coalesce(sum(a) filter (where line = 'cost_of_sales'), 0) + (select cogs from m))::bigint  cos,
      (coalesce(sum(a) filter (where type = 'expense' and line = 'operating'), 0)
        + (select losses from m))::bigint                                                         op,
      coalesce(sum(a) filter (where line = 'owner'), 0)::bigint                                   own,
      (coalesce(sum(a) filter (where type = 'expense' and counts_as = 'hidden_cost'), 0)
        + (select losses from m))::bigint                                                         hid,
      (count(*) + (select count(*) from entries e2
                    where e2.business_id = b and e2.entry_date between d1 and d2
                      and (e2.stock_batch_id is not null or e2.supplier_payment_id is not null)))::int n,
      (select count(distinct e3.entry_date) from entries e3
        where e3.business_id = b and e3.entry_date between d1 and d2)::int                        days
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

create or replace function report_by_category(b uuid, d1 date, d2 date)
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
      and e.stock_batch_id is null and e.supplier_payment_id is null
      and my_role(b) in ('owner', 'viewer')
    group by 1, 2, 3, 4, 5, 6
    union all
    -- The cost of the stock that was sold, and the stock that was lost.
    select 'expense'::text, null::uuid, s.k, null::text, s.l, s.h, s.v
    from (
      select 'stock_sold' k, 'cost_of_sales' l, 'normal' h, -sum(value_cents)::bigint v
        from stock_movements
       where business_id = b and kind = 'sale' and happened_on between d1 and d2
         and my_role(b) in ('owner', 'viewer')
      union all
      select 'stock_losses', 'operating', 'hidden_cost', -sum(value_cents)::bigint
        from stock_movements
       where business_id = b and kind in ('adjust', 'count') and happened_on between d1 and d2
         and my_role(b) in ('owner', 'viewer')
    ) s
    where s.v <> 0
  )
  select type, id, key, name, pnl_line, coalesce(counts_as, 'normal'), total,
         round(total * 100.0 / nullif(sum(total) over (partition by type), 0), 1)
  from x
  order by type, total desc;
$$;

create or replace function report_by_period(b uuid, d1 date, d2 date, grain text default 'day')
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
    select date_trunc(grain, en.entry_date::timestamp)::date period, en.type::text type, en.amount_cents,
           en.entry_date, coalesce(c.counts_as, 'normal') counts_as
    from entries en
    left join categories c on c.id = en.category_id
    where en.business_id = b and en.entry_date between d1 and d2
      and en.stock_batch_id is null and en.supplier_payment_id is null
      and my_role(b) in ('owner', 'viewer')
    union all
    -- The cost of the stock sold, and the stock lost, on the day it happened.
    select date_trunc(grain, mv.happened_on::timestamp)::date, 'expense', -mv.value_cents, null::date,
           case when mv.kind = 'sale' then 'normal' else 'hidden_cost' end
    from stock_movements mv
    where mv.business_id = b and mv.kind in ('sale', 'adjust', 'count')
      and mv.happened_on between d1 and d2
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

-- Sales per product: the exact cost from stock when the sale used stock, otherwise
-- estimated from the product's cost price. A loose sale counts as part of a pack.
create or replace function report_products(b uuid, d1 date, d2 date)
returns table (
  product_id uuid, name text, kind text, company_name text,
  qty numeric, sales bigint, est_cost bigint, profit bigint, margin_pct numeric
)
language sql stable as $$
  with x as (
    select p.id, p.name, p.kind, p.company_name,
           case when e.sold_loose then coalesce(e.quantity, 1) / p.pack_size else coalesce(e.quantity, 1) end q,
           e.amount_cents a,
           coalesce((select -sum(m.value_cents) from stock_movements m where m.entry_id = e.id and m.kind = 'sale'),
                    coalesce(e.quantity, 1) * p.cost_cents) c
    from entries e
    join products p on p.id = e.product_id
    where e.business_id = b and e.type = 'income'
      and e.entry_date between d1 and d2
      and my_role(b) in ('owner', 'viewer')
  )
  select id, name, kind, company_name,
         round(sum(q), 3),
         sum(a)::bigint,
         round(sum(c))::bigint,
         (sum(a) - round(sum(c)))::bigint,
         round((sum(a) - sum(c)) * 100.0 / nullif(sum(a), 0), 1)
  from x
  group by id, name, kind, company_name
  order by 8 desc;
$$;


-- ===== WHO MAY CALL WHAT =======================================================
revoke all on function stock_config(uuid) from public, anon;
revoke all on function stock_guard(uuid, text) from public, anon;
revoke all on function open_pack_once(uuid, uuid, uuid, date) from public, anon, authenticated;
revoke all on function stock_in(uuid, uuid, numeric, bigint, bigint, bigint, bigint, text, uuid, text, date, bigint, date, date, boolean, text) from public, anon;
revoke all on function record_sale(uuid, uuid, numeric, boolean, date, uuid, bigint, text) from public, anon;
revoke all on function open_pack(uuid, uuid, int, uuid, date) from public, anon;
revoke all on function adjust_stock(uuid, uuid, numeric, numeric, text, date, text) from public, anon;
revoke all on function count_stock(uuid, uuid, numeric, numeric, date, text) from public, anon;
revoke all on function undo_sale(uuid, uuid) from public, anon;
revoke all on function correct_movement(uuid, bigint, text) from public, anon;
revoke all on function pay_supplier(uuid, uuid, bigint, date, text) from public, anon;
revoke all on function stock_levels(uuid) from public, anon;
revoke all on function stock_overview(uuid) from public, anon;
revoke all on function stock_on_hand(uuid, date) from public, anon;
revoke all on function batch_profit(uuid, date, date) from public, anon;
revoke all on function slow_moving(uuid, int) from public, anon;
revoke all on function expiring_batches(uuid, int) from public, anon;
revoke all on function supplier_balances(uuid) from public, anon;
revoke all on function report_summary(uuid, date, date) from public, anon;
revoke all on function report_by_category(uuid, date, date) from public, anon;
revoke all on function report_by_period(uuid, date, date, text) from public, anon;
revoke all on function report_products(uuid, date, date) from public, anon;

grant execute on function stock_config(uuid) to authenticated;
grant execute on function stock_in(uuid, uuid, numeric, bigint, bigint, bigint, bigint, text, uuid, text, date, bigint, date, date, boolean, text) to authenticated;
grant execute on function record_sale(uuid, uuid, numeric, boolean, date, uuid, bigint, text) to authenticated;
grant execute on function open_pack(uuid, uuid, int, uuid, date) to authenticated;
grant execute on function adjust_stock(uuid, uuid, numeric, numeric, text, date, text) to authenticated;
grant execute on function count_stock(uuid, uuid, numeric, numeric, date, text) to authenticated;
grant execute on function undo_sale(uuid, uuid) to authenticated;
grant execute on function correct_movement(uuid, bigint, text) to authenticated;
grant execute on function pay_supplier(uuid, uuid, bigint, date, text) to authenticated;
grant execute on function stock_levels(uuid) to authenticated;
grant execute on function stock_overview(uuid) to authenticated;
grant execute on function stock_on_hand(uuid, date) to authenticated;
grant execute on function batch_profit(uuid, date, date) to authenticated;
grant execute on function slow_moving(uuid, int) to authenticated;
grant execute on function expiring_batches(uuid, int) to authenticated;
grant execute on function supplier_balances(uuid) to authenticated;
grant execute on function report_summary(uuid, date, date) to authenticated;
grant execute on function report_by_category(uuid, date, date) to authenticated;
grant execute on function report_by_period(uuid, date, date, text) to authenticated;
grant execute on function report_products(uuid, date, date) to authenticated;


-- ===== FEATURE SWITCHES (added Off; the admin turns them on) ===================
-- supplier_book (0006) stays a free feature and uses the suppliers table.
insert into feature_flags (key, name, description, category, min_plan, locked_free) values
  ('stock',         'Stock, batches and open packs', 'Count every product, load by load; profit uses the real cost.', 'stock', 'pro', false),
  ('stock_reports', 'Stock reports and alerts',      'Eight stock reports, low-stock and expiry alerts, the to-buy list.', 'stock', 'pro', false);


-- ===== A default category copied into a shop on demand keeps its P&L line ======
-- (0010 copied everything but pnl_line, so a copied "Stock" category fell on "operating".)
create or replace function sync_entry_category() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- A new, filled-in key typed into an UPDATE on its own (the old way) means "use this category".
  if tg_op = 'UPDATE'
     and new.category is not null
     and new.category is distinct from old.category
     and new.category_id is not distinct from old.category_id then
    new.category_id := null;
  end if;

  if new.category_id is null then
    if new.category is null then
      raise exception 'category_required' using errcode = '23514';
    end if;

    select c.id into new.category_id
      from categories c
     where c.business_id = new.business_id
       and c.type = new.type::text
       and c.key = new.category;

    if new.category_id is null then
      -- The shop does not have this default category yet: copy it.
      insert into categories (business_id, type, key, icon, color, counts_as, pnl_line, sort)
      select new.business_id, t.type, t.key, t.icon, t.color, t.counts_as, t.pnl_line, t.sort
        from categories t
       where t.business_id is null and t.type = new.type::text and t.key = new.category
         and not t.archived
      on conflict do nothing
      returning id into new.category_id;

      -- Another request may have copied it a moment ago.
      if new.category_id is null then
        select c.id into new.category_id
          from categories c
         where c.business_id = new.business_id and c.type = new.type::text and c.key = new.category;
      end if;
    end if;

    if new.category_id is null then
      raise exception 'unknown_category' using errcode = '23514';
    end if;
  end if;

  -- Keep the key column in step with the category (empty for custom categories).
  select c.key into new.category from categories c where c.id = new.category_id;
  return new;
end $$;
