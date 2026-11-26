// Neon Postgres (project BuckTheDuck, branch production; see neon.ts and .neon).
//
// Driver choice follows Neon's guidance for Vercel: node-postgres (`pg`) on the POOLED
// connection string, with the pool handed to Vercel via attachDatabasePool so Fluid compute
// can close idle clients before an instance is suspended. DATABASE_URL is the pooled
// (-pooler) URL for app traffic. DATABASE_URL_UNPOOLED is the direct one and belongs only to
// migrations, pg_dump and other session-level work, never to this pool.
//
// `neon deploy` / `neon env pull` write both URLs into .env locally. On Vercel set
// DATABASE_URL in Project → Settings → Environment Variables.
//
// Nothing in the app stores data here yet: auth, the app's tables and file storage are
// still on Supabase. This module is the server-side connection the Neon migration builds on.

const { Pool } = require('pg');

// Neon's URLs say sslmode=require. pg 8 treats that as verify-full (check the certificate and
// host name) but warns that pg 9 will weaken it to libpq's "encrypt only". Pin verify-full so
// the connection stays verified after that upgrade; Neon's certificates are publicly trusted.
const DATABASE_URL = (process.env.DATABASE_URL || '').replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, '$1verify-full');
const dbConfigured = !!DATABASE_URL;

let pool = null;
if (dbConfigured) {
  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 5,                       // per instance; PgBouncer on the -pooler host does the fan-in
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000, // a scaled-to-zero compute takes a moment to wake
  });
  // An idle client that errors (compute suspended, network blip) must not crash the server.
  pool.on('error', (err) => console.error('[db] idle client error:', err.message));
  try {
    const { attachDatabasePool } = require('@vercel/functions');
    attachDatabasePool(pool);
  } catch (e) {
    // Not fatal: outside Vercel the pool simply lives as long as the process.
  }
}

// Parameterised query: query('select * from t where id = $1', [id]).
async function query(text, params) {
  if (!pool) throw new Error('DATABASE_URL is not set');
  return pool.query(text, params);
}

// One round trip proving the server can reach Neon. Never throws; reports instead.
async function checkDatabase() {
  if (!pool) return { configured: false };
  const started = Date.now();
  try {
    const { rows } = await pool.query(
      "select current_database() as database, split_part(version(), ' ', 2) as version, now() as now"
    );
    return { configured: true, ok: true, ms: Date.now() - started, database: rows[0].database, postgres: rows[0].version };
  } catch (err) {
    return { configured: true, ok: false, ms: Date.now() - started, error: err.code || err.message };
  }
}

module.exports = { dbConfigured, query, checkDatabase, get pool() { return pool; } };
