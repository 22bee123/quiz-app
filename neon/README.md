# Moving Buck the Duck from Supabase to Neon

The live site still runs on Supabase. This folder holds the Neon side of the move, which is
done in phases so nothing changes for users until the switch-over.

## Phase 1 — Neon services and schema (done, except the schema export)

`neon.ts` declares the services and `neon deploy` applied them to the `production` branch:

| Supabase | Neon replacement | Settings |
| --- | --- | --- |
| Auth (email + password) | Neon Auth (Managed Better Auth) | email verification required (6-digit code), sessions revoked on password reset, trusted domain `https://www.bucktheduck.site` (localhost allowed) |
| PostgREST (`supabaseClient.from(...)`) | Data API | RLS policies from `supabase/migrations/` run unchanged (`auth.uid()` works the same) |
| Storage buckets `avatars`, `diagrams` | Object Storage buckets of the same names | public read; writes only with the server's credential |

Auth settings aren't part of `neon.ts`; they were set with:

```powershell
neon neon-auth config email-password update --require-email-verification --send-verification-email-on-sign-up --revoke-sessions-on-password-reset
neon neon-auth domain add https://www.bucktheduck.site
```

### Recreating the tables on Neon

The app's tables were made in the Supabase dashboard, so they aren't in the repo yet.

1. Add `SUPABASE_DB_URL` to `.env` (see `.env.example`), then run
   `node scripts/export-supabase-schema.js`. It only reads, writes
   `supabase/schema/public.sql`, and lists anything Neon can't take as-is.
2. On Neon, with `DATABASE_URL_UNPOOLED`, run in order: `supabase/schema/public.sql`,
   `supabase/migrations/*.sql`, then `neon/migrations/*.sql`.

`neon/migrations/20261126000000_data_api_grants.sql` gives signed-in users (`authenticated`)
table access through the Data API (Supabase did this automatically; RLS still limits rows)
and adds the `profiles` columns that replace Supabase `user_metadata`.

### Differences found in the compatibility check

- `role` is reserved in Neon Auth and custom user metadata isn't stored: name, username,
  role, school and avatar move to `profiles` (`study_role` for the role).
- Triggers on `neon_auth."user"` aren't allowed: the app creates the profiles row itself.
- `updateUser()` can't change email or password; password reset needs a set-new-password
  screen (Buck has none today).
- Signed-out Data API calls fail instead of returning nothing.
- Passwords can't be copied: existing users set a new one after the move.
- Production needs custom SMTP for auth emails (the shared sender is for development).

## Later phases

2. Browser client: `@neon/neon-js/supabase` in place of supabase.js, profile fields from
   `profiles`, a set-new-password screen.
3. Images: uploads through a server route with presigned URLs; store object keys, not URLs.
4. Server: verify Neon Auth JWTs (JWKS), delete-account against Neon.
5. Data: create users, map old ids to new ones, copy rows and files; Supabase stays
   read-only for 30 days.
6. Switch-over.
