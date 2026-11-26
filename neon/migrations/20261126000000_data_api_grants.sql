-- Neon: let the Data API reach the app's tables, and give profiles the fields that lived in
-- Supabase's user_metadata.
--
-- Run AFTER the tables exist on Neon (supabase/schema/public.sql from
-- scripts/export-supabase-schema.js, then supabase/migrations/*). Uses the unpooled
-- DATABASE_URL_UNPOOLED. Idempotent: safe to re-run.
--
-- Why grants: Supabase grants table access to its API roles automatically; Neon does not.
-- Without these, every supabaseClient.from(...) call through the Data API fails with
-- "permission denied". Row Level Security (supabase/migrations/20261015000000_row_level_security.sql)
-- still decides WHICH rows each user sees; grants only open the door to the table.
--
-- Nothing is granted to "anonymous" (signed-out visitors): the app reads no table while
-- signed out, matching the Supabase setup where no policy is granted to anon.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tables and sequences created later in this schema get the same access.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;

-- Neon Auth keeps no custom user metadata, and "role" is a reserved field there, so the
-- sign-up details the app stored in user_metadata move to the user's own profiles row
-- (writable only by that user under the buck_* RLS policies).
--   user_metadata.full_name  -> profiles.full_name
--   user_metadata.username   -> profiles.username
--   user_metadata.role       -> profiles.study_role   (student / teacher)
--   user_metadata.school     -> profiles.school
--   user_metadata.avatar_url -> profiles.avatar_url   (an object key in the avatars bucket,
--                                                      not a full URL: the bucket host is
--                                                      per-branch)
alter table if exists public.profiles add column if not exists full_name text;
alter table if exists public.profiles add column if not exists username text;
alter table if exists public.profiles add column if not exists study_role text;
alter table if exists public.profiles add column if not exists school text;
alter table if exists public.profiles add column if not exists avatar_url text;
