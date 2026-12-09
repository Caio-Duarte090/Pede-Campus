import pg from 'pg';

const { Pool } = pg;

export function databaseConnectionOptions(connectionString = process.env.DATABASE_URL) {
  if (connectionString) {
    let url;
    try {
      url = new URL(connectionString);
    } catch {
      throw new Error('DATABASE_URL deve ser uma URL PostgreSQL válida.');
    }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
      throw new Error('DATABASE_URL deve identificar um servidor e banco PostgreSQL.');
    }

    const previewDatabase = process.env.PREVIEW_DATABASE_NAME;
    if (process.env.VERCEL_ENV === 'preview' && previewDatabase) {
      if (!/^[a-z][a-z0-9_]{0,62}$/.test(previewDatabase)) {
        throw new Error('PREVIEW_DATABASE_NAME deve ser um nome PostgreSQL válido.');
      }
      url.pathname = '/' + previewDatabase;
    }

    const isLocal = !process.env.VERCEL && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (!isLocal) url.searchParams.set('sslmode', 'verify-full');
    return { connectionString: url.toString() };
  }

  const requiredVariables = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
  const missingVariables = requiredVariables.filter(name => !process.env[name]);
  if (missingVariables.length) {
    throw new Error(`Configure DATABASE_URL ou as variáveis locais ${missingVariables.join(', ')}.`);
  }

  const port = Number(process.env.DB_PORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT deve ser uma porta TCP válida.');
  }

  return {
    host: process.env.DB_HOST,
    port,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  };
}

export const pool = new Pool({
  ...databaseConnectionOptions(),
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 10000,
  max: process.env.VERCEL ? 3 : 10,
});
