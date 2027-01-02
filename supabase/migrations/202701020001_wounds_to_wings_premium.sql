-- Wounds to Wings is a premium-only PWA feature.
-- Run this migration in the linked Supabase project before relying on the UI gate.
-- check_feature_access() already requires an authenticated user, allows admins,
-- checks this feature's global enabled flag, and validates premium_enabled/expires_at.
insert into public.feature_controls(feature_key, enabled)
values ('wounds-to-wings', true)
on conflict (feature_key) do nothing;
