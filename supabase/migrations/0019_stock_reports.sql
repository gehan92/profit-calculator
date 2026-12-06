-- 0019_stock_reports.sql — the 8 Pro stock reports (spec D11 "Stock reports", step 2).
--
-- A report that is printed, downloaded or shared is written down in `report_exports` (its short ID
-- is printed in the footer). The table only accepted the 8 money reports of D10; this adds the 8
-- stock reports. Nothing else changes: the figures come from functions and tables that already
-- exist (stock_on_hand, batch_profit, slow_moving, expiring_batches, stock_batches, stock_movements),
-- which only the Owner and the Viewer can read. The reports sit behind the existing `stock_reports`
-- feature switch, which is Off until the admin turns it on.

do $$
declare
  old record;
begin
  -- The check was written inline in 0015 (so its name is generated): find it by what it checks.
  for old in
    select conname
      from pg_constraint
     where conrelid = 'report_exports'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%year_end%'
  loop
    execute format('alter table report_exports drop constraint %I', old.conname);
  end loop;
end $$;

alter table report_exports add constraint report_exports_kind_check check (kind in (
  'daily', 'monthly', 'expenses', 'real_profit', 'pnl', 'bank', 'products', 'year_end',
  'stock_on_hand', 'stock_movement', 'stock_purchases', 'stock_batch_profit',
  'stock_slow', 'stock_expiry', 'stock_losses', 'stock_count'
));
