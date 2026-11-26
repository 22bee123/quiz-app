// Neon Postgres, end to end against the real database in DATABASE_URL (loaded from .env by
// server.js). Skipped when it isn't set, e.g. in CI. Nothing is left behind: the write test
// uses a temporary table inside a transaction that is rolled back.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadServer, listen } = require('./helpers/server');

const { app } = loadServer({ env: { HEALTH_TOKEN: 'test-health-token' } });
const db = require('../lib/db');
const skip = db.dbConfigured ? false : 'DATABASE_URL is not set';

let api;
test.before(async () => { api = await listen(app); });
test.after(async () => { await api.close(); if (db.pool) await db.pool.end(); });

test('connects to Neon over the pooled URL', { skip }, async () => {
  assert.match(process.env.DATABASE_URL, /-pooler\./, 'app traffic must use the pooled (-pooler) host');
  const { rows } = await db.query('select 1 + $1::int as two', [1]);
  assert.equal(rows[0].two, 2);
});

test('writes and reads back a row, then leaves nothing behind', { skip }, async () => {
  const client = await db.pool.connect();
  try {
    await client.query('begin');
    await client.query('create temp table buck_db_check (id serial primary key, note text not null) on commit drop');
    const ins = await client.query('insert into buck_db_check (note) values ($1) returning id', ['quack']);
    const { rows } = await client.query('select note from buck_db_check where id = $1', [ins.rows[0].id]);
    assert.equal(rows[0].note, 'quack');
  } finally {
    await client.query('rollback');
    client.release();
  }
});

test('the detailed health view reports the database; the public one does not touch it', { skip }, async () => {
  const detail = await (await fetch(api.base + '/api/health?token=test-health-token')).json();
  assert.equal(detail.database.ok, true, JSON.stringify(detail.database));
  assert.equal(detail.database.configured, true);
  assert.match(detail.database.postgres, /^\d+/);

  const pub = await (await fetch(api.base + '/api/health')).json();
  assert.equal(pub.database, undefined, 'public health must not wake the database');
});
