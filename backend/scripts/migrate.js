import { readdir, readFile } from 'node:fs/promises';

if (process.env.DATABASE_URL_UNPOOLED) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
}

const { pool } = await import('../src/db/pool.js');
const database = new URL('../../database/', import.meta.url);

async function applyMigrations() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('pedecampus:migrations'))");
    const { rows: [state] } = await client.query(
      `SELECT to_regclass('public.campus') IS NOT NULL AS initialized,
              to_regclass('public.pedecampus_migrations') IS NOT NULL AS tracked`,
    );
    if (state.initialized && !state.tracked) {
      throw new Error('Banco existente sem histórico automático. Confira as migrações já aplicadas antes de executar SQL neste banco.');
    }

    await client.query(
      `CREATE TABLE IF NOT EXISTS public.pedecampus_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
       )`,
    );

    const { rows } = await client.query('SELECT name FROM public.pedecampus_migrations');
    const applied = new Set(rows.map(row => row.name));
    const migrations = (await readdir(new URL('migrations/', database)))
      .filter(name => /^\d{3}_.+\.sql$/.test(name) && Number(name.slice(0, 3)) >= 3)
      .sort()
      .map(name => 'migrations/' + name);

    const pending = ['schema.sql', ...migrations, 'bootstrap_campuses.sql'].filter(name => !applied.has(name));
    for (const name of pending) {
      const file = (await readFile(new URL(name, database), 'utf8')).replace(/^\uFEFF/, '');
      // As migrações manuais têm sua própria transação. O script usa uma única transação.
      const sql = file.replace(/^BEGIN;[ \t]*\r?$/m, '').replace(/\bCOMMIT;\s*$/, '');
      await client.query(sql);
      await client.query('INSERT INTO public.pedecampus_migrations (name) VALUES ($1)', [name]);
    }

    await client.query('COMMIT');
    for (const name of pending) console.log('Aplicado: ' + name);
    if (!pending.length) console.log('Banco de dados atualizado.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

try {
  await applyMigrations();
} catch (error) {
  console.error(error.code ? 'Migração interrompida (' + error.code + ').' : error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
