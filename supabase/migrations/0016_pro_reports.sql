-- 0016: what the Pro reports (Part D10) need on top of 0015.
--   * `business_tier(b)`: the plan the shop is on, so an accountant (Viewer) can
--     open the Pro reports of an owner who pays, whatever plan the Viewer is on;
--   * the private Storage bucket "logos" for the shop logo (Pro, spec D10).
-- No existing table or function is changed.

-- ===== THE SHOP'S PLAN ========================================================
-- A shop is on the plan of its owner ("free", "pro" or "business"). Only people
-- who belong to the shop get an answer; for anybody else it is null.
create function business_tier(b uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
           when my_role(b) is null then null
           else user_tier((select owner_id from businesses where id = b))
         end;
$$;
revoke all on function business_tier(uuid) from public, anon;
grant execute on function business_tier(uuid) to authenticated;

-- ===== SHOP LOGO (Storage bucket "logos") =====================================
-- One small picture per shop at logos/<business id>/logo (PNG or JPG, 500 KB).
-- The bucket is private: the reports read the file through the person's own login,
-- never by a public address. The Owner (and the Viewer, for the reports they open)
-- may read it; only the Owner of a shop on Pro or Business may add or replace it,
-- and the Owner can always remove it (so a shop that left Pro can take its logo away).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', false, 524288, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The shop a logo file belongs to ("<shop id>/logo" → the shop id); null for any other path.
create function logo_business(name text) returns uuid
language sql immutable as $$
  select case
           when name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/logo$'
           then split_part(name, '/', 1)::uuid
         end;
$$;
grant execute on function logo_business(text) to anon, authenticated;

create policy logos_select on storage.objects for select to authenticated
  using (bucket_id = 'logos' and my_role(logo_business(name)) in ('owner', 'viewer'));

create policy logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and my_role(logo_business(name)) = 'owner'
              and business_tier(logo_business(name)) in ('pro', 'business'));

create policy logos_update on storage.objects for update to authenticated
  using (bucket_id = 'logos' and my_role(logo_business(name)) = 'owner')
  with check (bucket_id = 'logos' and my_role(logo_business(name)) = 'owner'
              and business_tier(logo_business(name)) in ('pro', 'business'));

create policy logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and my_role(logo_business(name)) = 'owner');
