import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Neon Auth (Managed Better Auth) replaces Supabase Auth. Users live in neon_auth.*,
  // and auth.uid() returns their uuid, so supabase/migrations' RLS policies run unchanged.
  auth: true,
  // PostgREST-compatible API so the browser's existing supabaseClient.from(...) queries keep
  // working through @neon/neon-js/supabase, with RLS enforcing per-user access.
  dataApi: true,
  // Replace the Supabase Storage buckets of the same names. Both are read anonymously by
  // URL (avatars in profiles, diagram images inside StudyPacks); writes need credentials,
  // which stay on the server (uploads go through an /api/upload route, phase 3).
  buckets: {
    avatars: { access: "public_read" },
    diagrams: { access: "public_read" },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
