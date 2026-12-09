-- 0020: tools for the admin panel (users and team, plans, features).
--
-- 1. FILTERS on the user list: role (user / support / admin / team), status and
--    plan. The list also says when a plan ends and whether it came from a payment
--    gateway or was given by hand ("manual"). Contact details stay masked.
-- 2. PLAN FACTS in one user's summary (when the plan ends, who gave it).
-- 3. PLANS ENDING SOON: who loses Pro in the next days (masked contact, no money).
-- 4. FEATURE USAGE: how many shops use products, stock, suppliers and reports.
--    Counts only: nothing a shop wrote or earned is returned.
-- 5. TESTERS of a feature switch (beta testers, with masked contact).
-- 6. SIGN OUT EVERYWHERE: removes every login of one user. Only the secret-key
--    server code may call it (the app checks that the caller is an Admin first).
--
-- Giving or removing Pro and changing a platform role need no new function: the
-- admin server code writes `subscriptions` and `profiles` with the secret key and
-- writes the audit row, like block / unblock / delete already do.


-- ===== SMALL HELPERS (used only inside the functions below) ===================
create function mask_email(p_email text) returns text
language sql immutable set search_path = public as $$
  select case when coalesce(p_email, '') = '' then null
              else left(p_email, 1) || '***@' || split_part(p_email, '@', 2) end;
$$;
revoke all on function mask_email(text) from public, anon, authenticated;

-- The plan a user has right now, with its end date and where it came from.
-- Same choice as user_tier(): the highest tier among running subscriptions; no row = Free.
create function current_plan(uid uuid)
returns table (tier text, ends_at timestamptz, gateway text, status text)
language sql stable security definer set search_path = public as $$
  select p.tier, s.current_period_end, s.gateway, s.status
  from subscriptions s
  join plans p on p.code = s.plan_code
  where s.user_id = uid
    and s.status in ('trialing', 'active', 'past_due')
    and (s.current_period_end is null or s.current_period_end > now())
  order by case p.tier when 'business' then 2 when 'pro' then 1 else 0 end desc,
           s.current_period_end desc nulls first
  limit 1;
$$;
revoke all on function current_plan(uuid) from public, anon, authenticated;


-- ===== 1. USER LIST WITH FILTERS ==============================================
drop function admin_find_users(text, int, int);

create function admin_find_users(
  p_query  text default null,
  p_limit  int  default 25,
  p_offset int  default 0,
  p_role   text default null,   -- 'user', 'support', 'admin' or 'team' (support + admin)
  p_status text default null,   -- 'active' or 'blocked'
  p_tier   text default null    -- 'free', 'pro' or 'business'
)
returns table (
  user_id        uuid,
  email_masked   text,
  phone_masked   text,
  created_at     timestamptz,
  last_active_at timestamptz,
  platform_role  platform_role,
  status         text,
  tier           text,
  plan_ends_at   timestamptz,
  plan_gateway   text,
  shops_count    int,
  entries_count  bigint,
  total_count    bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  needle     text := btrim(coalesce(p_query, ''));
  digits     text := regexp_replace(btrim(coalesce(p_query, '')), '\D', '', 'g');
  as_phone   boolean;
  local_form text;
begin
  if not is_team() then
    raise exception 'forbidden';
  end if;
  if p_role is not null and p_role not in ('user', 'support', 'admin', 'team') then
    raise exception 'invalid_filter';
  end if;
  if p_status is not null and p_status not in ('active', 'blocked') then
    raise exception 'invalid_filter';
  end if;
  if p_tier is not null and p_tier not in ('free', 'pro', 'business') then
    raise exception 'invalid_filter';
  end if;

  as_phone   := needle ~ '^[+0-9 ()-]+$' and length(digits) >= 8;
  local_form := case when left(digits, 1) = '0' then '94' || substr(digits, 2) end;

  return query
  select p.id,
         mask_email(u.email::text),
         mask_phone(u.phone::text),
         p.created_at,
         p.last_active_at,
         p.platform_role,
         p.status,
         coalesce(cp.tier, 'free'),
         cp.ends_at,
         cp.gateway,
         (select count(*)::int from businesses b where b.owner_id = p.id),
         (select count(*) from entries e
            join businesses b on b.id = e.business_id
           where b.owner_id = p.id),
         count(*) over ()
  from profiles p
  join auth.users u on u.id = p.id
  left join lateral current_plan(p.id) cp on true
  where (needle = ''
         or lower(coalesce(u.email::text, '')) = lower(needle)
         or (as_phone and coalesce(u.phone::text, '') <> ''
             and regexp_replace(u.phone::text, '\D', '', 'g') in (digits, coalesce(local_form, digits)))
         or p.id::text = lower(needle))
    and (p_role is null
         or (p_role = 'team' and p.platform_role in ('support', 'admin'))
         or p.platform_role::text = p_role)
    and (p_status is null or p.status = p_status)
    and (p_tier is null or coalesce(cp.tier, 'free') = p_tier)
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end $$;

revoke all on function admin_find_users(text, int, int, text, text, text) from public, anon;
grant execute on function admin_find_users(text, int, int, text, text, text) to authenticated;


-- ===== 2. ONE USER: the same facts as 0008 plus the plan's end and source ======
create or replace function admin_user_summary(p_user_id uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_team() then
    raise exception 'forbidden';
  end if;

  return (
    select json_build_object(
      'id',                   p.id,
      'email_masked',         mask_email(u.email::text),
      'phone_masked',         mask_phone(u.phone::text),
      'created_at',           p.created_at,
      'last_active_at',       p.last_active_at,
      'platform_role',        p.platform_role,
      'status',               p.status,
      'tier',                 coalesce(cp.tier, 'free'),
      'plan_ends_at',         cp.ends_at,
      'plan_gateway',         cp.gateway,
      'support_access_until', p.support_access_until,
      'support_access_on',    coalesce(p.support_access_until > now(), false),
      'shops_count',          (select count(*) from businesses b where b.owner_id = p.id),
      'memberships_count',    (select count(*) from business_members m
                                where m.user_id = p.id and m.role <> 'owner'),
      'entries_count',        (select count(*) from entries e
                                 join businesses b on b.id = e.business_id
                                where b.owner_id = p.id)
    )
    from profiles p
    join auth.users u on u.id = p.id
    left join lateral current_plan(p.id) cp on true
    where p.id = p_user_id
  );
end $$;


-- ===== 3. PLANS ENDING SOON (Admin) ===========================================
create function admin_plans_ending(p_days int default 14)
returns table (
  user_id      uuid,
  email_masked text,
  tier         text,
  gateway      text,
  status       text,
  ends_at      timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  return query
  select p.id, mask_email(u.email::text), cp.tier, cp.gateway, cp.status, cp.ends_at
  from profiles p
  join auth.users u on u.id = p.id
  cross join lateral current_plan(p.id) cp
  where cp.tier in ('pro', 'business')
    and cp.ends_at is not null
    and cp.ends_at <= now() + make_interval(days => least(greatest(coalesce(p_days, 14), 1), 365))
  order by cp.ends_at, p.id
  limit 50;
end $$;

revoke all on function admin_plans_ending(int) from public, anon;
grant execute on function admin_plans_ending(int) to authenticated;


-- ===== 4. FEATURE USAGE (Admin): counts of shops, never what they hold =========
create function admin_feature_usage() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  return json_build_object(
    'shops_total',          (select count(*) from businesses),
    'shops_with_products',  (select count(distinct business_id) from products where not archived),
    'shops_with_stock',     (select count(distinct business_id) from stock_batches where not cancelled),
    'shops_with_suppliers', (select count(distinct business_id) from suppliers where not archived),
    'shops_with_reports',   (select count(distinct business_id) from report_exports
                              where created_at > now() - interval '30 days'),
    'pro_users',            (select count(*) from profiles p where user_tier(p.id) in ('pro', 'business')),
    'given_pro_users',      (select count(distinct s.user_id) from subscriptions s
                              where s.gateway = 'manual' and s.status in ('trialing', 'active')
                                and (s.current_period_end is null or s.current_period_end > now()))
  );
end $$;

revoke all on function admin_feature_usage() from public, anon;
grant execute on function admin_feature_usage() to authenticated;


-- ===== 5. TESTERS OF A FEATURE SWITCH (Admin) =================================
create function admin_feature_testers(p_key text)
returns table (user_id uuid, email_masked text, enabled boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  return query
  select o.user_id, mask_email(u.email::text), o.enabled
  from feature_overrides o
  join auth.users u on u.id = o.user_id
  where o.feature_key = p_key
  order by o.user_id;
end $$;

revoke all on function admin_feature_testers(text) from public, anon;
grant execute on function admin_feature_testers(text) to authenticated;


-- ===== 6. SIGN A USER OUT OF EVERY DEVICE (server code only) ===================
-- Removes the user's logins. Their refresh tokens go with them, so no device can
-- get a new access token; an access token already issued stays valid until it
-- expires (up to one hour). Returns how many logins were removed.
create function admin_sign_out_user(target uuid) returns int
language plpgsql security definer set search_path = public, auth as $$
declare
  removed int;
begin
  delete from auth.sessions where user_id = target;
  get diagnostics removed = row_count;
  return removed;
end $$;

revoke all on function admin_sign_out_user(uuid) from public, anon, authenticated;
