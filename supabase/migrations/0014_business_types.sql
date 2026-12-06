-- ============================================================================
-- 0014 — More business types (spec C1.7 and D11, "business types 5 -> 13")
--
-- Shop setup and Account -> Profile now offer General shop, Grocery, Fertilizer
-- / agro, Pharmacy, Hardware, Clothes, Restaurant, Bakery, Home business,
-- Salon / service, Transport and Other. The database accepts 13 codes: today's
-- five plus grocery, agro, pharmacy, hardware, clothes, restaurant, bakery and
-- salon ("service" stays valid: it is what shops that chose "Service" earlier
-- have stored).
--
-- The default categories follow the new types:
--   Stock           -> shop, home, grocery, agro, pharmacy, hardware, clothes
--   Ingredients     -> home, bakery, restaurant
--   Service income  -> service, transport, salon
-- A shop gets them when it is made and again whenever it changes its type (the
-- trigger from 0007); nothing is ever removed from a shop. Shops that already
-- exist keep the categories they have.
--
-- Stock settings per business type belong to the stock migration, not to this one.
-- ============================================================================

alter table businesses drop constraint businesses_business_type_check;
alter table businesses add constraint businesses_business_type_check
  check (business_type in (
    'shop', 'home', 'transport', 'service', 'other',
    'grocery', 'agro', 'pharmacy', 'hardware', 'clothes', 'restaurant', 'bakery', 'salon'
  ));

update categories set business_types = '{shop,home,grocery,agro,pharmacy,hardware,clothes}'
 where business_id is null and type = 'expense' and key = 'stock';

update categories set business_types = '{home,bakery,restaurant}'
 where business_id is null and type = 'expense' and key = 'ingredients';

update categories set business_types = '{service,transport,salon}'
 where business_id is null and type = 'income' and key = 'service_income';
