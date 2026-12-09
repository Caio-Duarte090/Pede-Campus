import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { pool } from '../db/pool.js';

const API_ORIGIN = 'https://api.mercadopago.com';
const CALLBACK_PATH = '/api/empresa/mercado-pago/retorno';
const AUTHORIZATION_DURATION_MS = 600_000;
const REFRESH_MARGIN_MS = 300_000;

export const sellerIdPattern = /^[1-9]\d{0,29}$/;

export class MercadoPagoConnectionError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

export function marketplaceRequested() {
  return process.env.PAYMENT_PROVIDER === 'mercado_pago_marketplace';
}

export function marketplaceConfig() {
  const { MERCADO_PAGO_CLIENT_ID: clientId, MERCADO_PAGO_CLIENT_SECRET: clientSecret,
    MERCADO_PAGO_ENCRYPTION_KEY: encryptionKey, MERCADO_PAGO_WEBHOOK_SECRET: webhookSecret,
    APP_PUBLIC_URL: publicUrl, VERCEL_ENV: environment } = process.env;
  if (!marketplaceRequested() || environment !== 'production' || !sellerIdPattern.test(clientId || '') ||
      !clientSecret || !webhookSecret || !/^[a-f\d]{64}$/i.test(encryptionKey || '')) return null;
  try {
    const url = new URL(publicUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return {
      clientId, clientSecret, webhookSecret, origin: url.origin,
      redirectUri: url.origin + CALLBACK_PATH, encryptionKey: Buffer.from(encryptionKey, 'hex'),
    };
  } catch {
    return null;
  }
}

function configured() {
  const config = marketplaceConfig();
  if (!config) throw new MercadoPagoConnectionError('A conexão do Mercado Pago está indisponível.', 503);
  return config;
}

function sha256(value, encoding) {
  return createHash('sha256').update(value).digest(encoding);
}

function encrypt(token, companyId, config) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', config.encryptionKey, iv);
  cipher.setAAD(Buffer.from(String(companyId)));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(token), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function decrypt(stored, companyId, config) {
  const buffer = Buffer.from(stored, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', config.encryptionKey, buffer.subarray(0, 12));
  decipher.setAAD(Buffer.from(String(companyId)));
  decipher.setAuthTag(buffer.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString('utf8'));
}

async function exchange(config, grant) {
  let response;
  let result;
  try {
    response = await fetch(API_ORIGIN + '/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, ...grant }),
      signal: AbortSignal.timeout(8000),
    });
    result = await response.json();
  } catch {
    throw new MercadoPagoConnectionError('O Mercado Pago não respondeu à autorização.');
  }
  const scopes = typeof result.scope === 'string' ? result.scope.split(/\s+/) : [];
  if (!response.ok || result.live_mode !== true || !sellerIdPattern.test(String(result.user_id)) ||
      !['read', 'write', 'offline_access'].every(scope => scopes.includes(scope)) ||
      typeof result.access_token !== 'string' || !result.access_token ||
      typeof result.refresh_token !== 'string' || !result.refresh_token ||
      !Number.isSafeInteger(result.expires_in) || result.expires_in < 1 || result.expires_in > 366 * 86400) {
    throw new MercadoPagoConnectionError('O Mercado Pago não confirmou a autorização da loja.');
  }
  return {
    collector: String(result.user_id),
    token: result.access_token,
    refreshToken: result.refresh_token,
    expiresAt: new Date(Date.now() + result.expires_in * 1000),
  };
}

export async function startSellerAuthorization(companyId) {
  const config = configured();
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO mercado_pago_autorizacao (id_empresa, estado_hash, expira_em)
     VALUES ($1, $2, $3)
     ON CONFLICT (id_empresa) DO UPDATE
       SET estado_hash = EXCLUDED.estado_hash, expira_em = EXCLUDED.expira_em`,
    [companyId, sha256(state, 'hex'), new Date(Date.now() + AUTHORIZATION_DURATION_MS)],
  );
  const url = new URL('https://auth.mercadopago.com/authorization');
  url.search = new URLSearchParams({
    client_id: config.clientId, response_type: 'code', platform_id: 'mp', state,
    redirect_uri: config.redirectUri, code_challenge: sha256(verifier, 'base64url'), code_challenge_method: 'S256',
  });
  return { url: url.href, cookie: state + '.' + verifier };
}

export async function finishSellerAuthorization({ state, code, cookie }) {
  const config = configured();
  const [browserState, verifier, overflow] = (cookie || '').split('.');
  const validRandomValue = /^[A-Za-z0-9_-]{43}$/;
  if (!validRandomValue.test(state || '') || state !== browserState || !validRandomValue.test(verifier || '') ||
      overflow !== undefined || typeof code !== 'string' || !code || code.length > 1024) {
    throw new MercadoPagoConnectionError('A autorização expirou ou não corresponde a este navegador.', 400);
  }
  const consumed = await pool.query(
    `DELETE FROM mercado_pago_autorizacao WHERE estado_hash = $1 AND expira_em > NOW()
     RETURNING id_empresa`,
    [sha256(state, 'hex')],
  );
  const companyId = consumed.rows[0]?.id_empresa;
  if (!companyId) throw new MercadoPagoConnectionError('A autorização expirou ou já foi usada.', 400);
  const access = await exchange(config, {
    grant_type: 'authorization_code', code, redirect_uri: config.redirectUri, code_verifier: verifier,
  });
  try {
    const saved = await pool.query(
      `INSERT INTO mercado_pago_vendedor (id_empresa, collector_id, credenciais, expira_em)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id_empresa) DO UPDATE SET credenciais = EXCLUDED.credenciais, expira_em = EXCLUDED.expira_em
       WHERE mercado_pago_vendedor.collector_id = EXCLUDED.collector_id`,
      [companyId, access.collector, encrypt({ token: access.token, refreshToken: access.refreshToken }, companyId, config), access.expiresAt],
    );
    if (!saved.rowCount) throw new MercadoPagoConnectionError('Esta loja já está vinculada a outra conta do Mercado Pago.', 409);
  } catch (error) {
    if (error.code === '23505') throw new MercadoPagoConnectionError('Esta conta do Mercado Pago já está vinculada a outra loja.', 409);
    throw error;
  }
}

export async function connectedMercadoPagoSeller(companyId) {
  if (!marketplaceConfig() || !Number.isInteger(companyId) || companyId < 1) return false;
  const found = await pool.query('SELECT 1 FROM mercado_pago_vendedor WHERE id_empresa = $1', [companyId]);
  return Boolean(found.rowCount);
}

export async function marketplaceSellerAccess({ companyId, collector }) {
  const config = configured();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT id_empresa, collector_id, credenciais, expira_em FROM mercado_pago_vendedor
        WHERE id_empresa = $1 OR collector_id = $2 FOR UPDATE`,
      [companyId ?? null, collector ?? null],
    );
    const seller = result.rows[0];
    if (!seller) throw new MercadoPagoConnectionError('A loja ainda não vinculou uma conta do Mercado Pago.', 409);
    const credentials = decrypt(seller.credenciais, seller.id_empresa, config);
    let token = credentials.token;
    if (seller.expira_em.getTime() <= Date.now() + REFRESH_MARGIN_MS) {
      const access = await exchange(config, { grant_type: 'refresh_token', refresh_token: credentials.refreshToken });
      if (access.collector !== seller.collector_id) throw new MercadoPagoConnectionError('O Mercado Pago retornou uma conta diferente.');
      await client.query(
        'UPDATE mercado_pago_vendedor SET credenciais = $1, expira_em = $2 WHERE id_empresa = $3',
        [encrypt({ token: access.token, refreshToken: access.refreshToken }, seller.id_empresa, config), access.expiresAt, seller.id_empresa],
      );
      token = access.token;
    }
    await client.query('COMMIT');
    return { token, collector: seller.collector_id, companyId: seller.id_empresa, origin: config.origin, live: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
