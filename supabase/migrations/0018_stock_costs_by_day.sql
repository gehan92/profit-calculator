-- =============================================================================
-- 0018 — The cost of the stock sold, and the stock lost, day by day
--
-- Home and Summary add up the shop's money entries. For a shop that keeps stock
-- those entries are not enough: the money paid for a delivery is cash going out, not
-- a cost of the goods sold, and nothing in the entries says what the sold goods
-- cost or what was lost (damaged, expired, count differences). The reports (0017)
-- already work this out in the database. This function gives the same two numbers
-- for each day, so Home and Summary can show exactly the same profit as the
-- reports, and the three screens can never disagree.
--
--   cost_of_sales = what the goods that were sold cost (undone and corrected sales
--                   are opposite rows in the history, so they cancel out)
--   losses        = stock written off or found again by an adjustment or a count
--                   (shown as a hidden cost, like the reports do)
--
-- Only Owner and Viewer get rows (Staff never see costs). A shop without stock has
-- no history rows, so it gets no rows and every number stays what it was.
-- =============================================================================

create function stock_costs_by_day(b uuid, d1 date, d2 date)
returns table (day date, cost_of_sales bigint, losses bigint)
language sql stable as $$
  select m.happened_on,
         coalesce(-sum(m.value_cents) filter (where m.kind = 'sale'), 0)::bigint,
         coalesce(-sum(m.value_cents) filter (where m.kind in ('adjust', 'count')), 0)::bigint
    from stock_movements m
   where m.business_id = b
     and m.happened_on between d1 and d2
     and my_role(b) in ('owner', 'viewer')
   group by m.happened_on
  having coalesce(sum(m.value_cents) filter (where m.kind = 'sale'), 0) <> 0
      or coalesce(sum(m.value_cents) filter (where m.kind in ('adjust', 'count')), 0) <> 0
   order by m.happened_on;
$$;

revoke all on function stock_costs_by_day(uuid, date, date) from public, anon;
grant execute on function stock_costs_by_day(uuid, date, date) to authenticated;
