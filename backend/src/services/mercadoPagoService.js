import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { pool } from '../db/pool.js';
import {
  marketplaceConfig, marketplaceRequested, marketplaceSellerAccess, sellerIdPattern,
} from './mercadoPagoMarketplace.js';

const API_URL = 'https://api.mercadopago.com';
const REFERENCE = /^pedecampus-([1-9]\d{0,9})$/;
const PAYMENT_ID = /^[1-9]\d{0,29}$/;

export class MercadoPagoError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function mercadoPagoConfig() {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  const webhookSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  const collector = process.env.MERCADO_PAGO_COLLECTOR_ID;
  let origin;
  try {
    const base = new URL(process.env.APP_PUBLIC_URL);
    if (base.protocol === 'https:' && !base.username && !base.password) origin = base.origin;
  } catch {
    return null;
  }
  return process.env.MERCADO_PAGO_TEST_MODE === 'true' && token && webhookSecret &&
    PAYMENT_ID.test(collector || '') && origin ? { token, webhookSecret, collector, origin, live: false } : null;
}

export function providerConfig() {
  const selected = process.env.PAYMENT_PROVIDER;
  if (marketplaceRequested()) return { provider: 'mercado_pago', enabled: Boolean(marketplaceConfig()) };
  const hasAsaas = Boolean(process.env.ASAAS_API_KEY);
  const provider = selected === 'mercado_pago' ? 'mercado_pago' : 'asaas';
  return { provider, enabled: provider === 'asaas' ? hasAsaas : Boolean(mercadoPagoConfig()) };
}

function requireConfig() {
  const config = mercadoPagoConfig();
  if (!config) throw new MercadoPagoError(503, 'O Mercado Pago em modo de teste precisa ser configurado.');
  return config;
}

function providerUnavailable(providerStatus) {
  const error = new MercadoPagoError(502, 'Não foi possível consultar o Mercado Pago.');
  error.providerStatus = providerStatus;
  return error;
}

async function mpRequest(config, path, options = {}) {
  let result;
  try {
    result = await fetch(API_URL + path, {
      ...options,
      headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw providerUnavailable();
  }
  if (!result.ok) throw providerUnavailable(result.status);
  try {
    return await result.json();
  } catch {
    throw providerUnavailable();
  }
}

function orderReference(orderId) {
  return 'pedecampus-' + orderId;
}

function amountInCents(value) {
  const matched = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!matched) return null;
  return BigInt(matched[1]) * 100n + BigInt((matched[2] || '').padEnd(2, '0'));
}

function checkedCheckoutUrl(value, live) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    const validHost = live
      ? ['www.mercadopago.com.br', 'www.mercadopago.com'].includes(host)
      : ['sandbox.mercadopago.com.br', 'sandbox.mercadopago.com'].includes(host);
    if (url.protocol === 'https:' && validHost && !url.username && !url.password) return url.href;
  } catch {
    // The provider returned an incomplete checkout response.
  }
  throw providerUnavailable();
}

async function withOrderPayment(orderId, action) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const order = await client.query(
      'SELECT id_pedido, status, valor_total, FK_CLIENTE_id_cliente AS "customerId", FK_ESTABELECIMENTO_id_empresa AS "companyId" FROM PEDIDO WHERE id_pedido = $1 FOR UPDATE',
      [orderId],
    );
    const payment = await client.query(
      `SELECT forma_pagamento AS method, status_pagamento AS status,
              mercado_pago_preference_id AS "preferenceId", mercado_pago_checkout_url AS "checkoutUrl",
              mercado_pago_preference_attempted_at AS "attemptedAt", mercado_pago_payment_id AS "paymentId"
         FROM PAGAMENTO WHERE FK_PEDIDO_id_pedido = $1 FOR UPDATE`,
      [orderId],
    );
    if (!order.rowCount || !payment.rowCount) throw new MercadoPagoError(404, 'Pedido não encontrado.');
    const result = await action(client, order.rows[0], payment.rows[0]);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function ownedOrderCompany(orderId, customerId) {
  const owned = await pool.query(
    'SELECT FK_ESTABELECIMENTO_id_empresa AS "companyId" FROM PEDIDO WHERE id_pedido = $1 AND FK_CLIENTE_id_cliente = $2',
    [orderId, customerId],
  );
  if (!owned.rowCount) throw new MercadoPagoError(404, 'Pedido não encontrado.');
  return owned.rows[0].companyId;
}

export async function createPreference({ customerId, orderId }) {
  const config = marketplaceRequested()
    ? await marketplaceSellerAccess({ companyId: await ownedOrderCompany(orderId, customerId) })
    : requireConfig();
  if (providerConfig().provider !== 'mercado_pago') {
    throw new MercadoPagoError(409, 'O Mercado Pago não é o provedor selecionado.');
  }
  const reservation = await withOrderPayment(orderId, async (client, order, payment) => {
    if (order.customerId !== customerId) throw new MercadoPagoError(404, 'Pedido não encontrado.');
    if (payment.method !== 'mercado_pago' || order.status !== 'aguardando_pagamento' || payment.status === 'aprovado') {
      throw new MercadoPagoError(409, 'Este pedido não está aguardando um pagamento do Mercado Pago.');
    }
    if (payment.preferenceId && payment.checkoutUrl) {
      return { preferenceId: payment.preferenceId, checkoutUrl: checkedCheckoutUrl(payment.checkoutUrl, config.live) };
    }
    if (payment.attemptedAt) {
      throw new MercadoPagoError(409, 'Já existe uma tentativa para este pedido. Aguarde a confirmação antes de iniciar outra.');
    }
    const amount = amountInCents(order.valor_total);
    if (!amount || amount < 0n) throw new MercadoPagoError(409, 'O total do pedido não pode ser cobrado.');
    await client.query(
      'UPDATE PAGAMENTO SET mercado_pago_preference_attempted_at = CURRENT_TIMESTAMP WHERE FK_PEDIDO_id_pedido = $1',
      [orderId],
    );
    return { unitPrice: Number(amount) / 100 };
  });
  if (reservation.preferenceId) return reservation;

  // Preferences does not promise remote idempotency. A timeout is left for reconciliation.
  const returnUrl = config.origin + '/?mp_order=' + orderId;
  let preference;
  try {
    preference = await mpRequest(config, '/checkout/preferences', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ title: 'Pedido PedeCampus #' + orderId, quantity: 1, currency_id: 'BRL', unit_price: reservation.unitPrice }],
        external_reference: orderReference(orderId),
        notification_url: config.origin + '/api/webhooks/mercado-pago',
        back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
        auto_return: 'approved',
      }),
    });
  } catch (error) {
    if ([400, 401, 403, 404, 422].includes(error.providerStatus)) {
      await pool.query(
        'UPDATE PAGAMENTO SET mercado_pago_preference_attempted_at = NULL WHERE FK_PEDIDO_id_pedido = $1 AND mercado_pago_preference_id IS NULL',
        [orderId],
      );
    }
    throw error;
  }

  const checkoutUrl = checkedCheckoutUrl(config.live ? preference.init_point : preference.sandbox_init_point, config.live);
  if (typeof preference.id !== 'string' || !preference.id || preference.id.length > 120 ||
      String(preference.collector_id) !== config.collector) throw providerUnavailable();
  await pool.query(
    `UPDATE PAGAMENTO SET mercado_pago_preference_id = $1, mercado_pago_checkout_url = $2
      WHERE FK_PEDIDO_id_pedido = $3 AND forma_pagamento = 'mercado_pago'`,
    [preference.id, checkoutUrl, orderId],
  );
  return { preferenceId: preference.id, checkoutUrl };
}

export function signedPaymentId(request) {
  const config = marketplaceRequested() ? marketplaceConfig() : mercadoPagoConfig();
  const id = request.query['data.id'];
  const requestId = request.get('x-request-id');
  const header = request.get('x-signature') || '';
  if (!config || typeof id !== 'string' || !PAYMENT_ID.test(id) || !requestId) return null;
  const parts = new Map(header.split(',').map(entry => entry.trim().split('=')));
  const timestamp = parts.get('ts');
  const digest = parts.get('v1');
  if (!/^\d+$/.test(timestamp || '') || !/^[a-f\d]{64}$/i.test(digest || '')) return null;
  const expected = createHmac('sha256', config.webhookSecret)
    .update('id:' + id + ';request-id:' + requestId + ';ts:' + timestamp + ';').digest();
  return timingSafeEqual(expected, Buffer.from(digest, 'hex')) ? id : null;
}

export async function confirmPayment(paymentId, expectedOrderId, customerId, webhookSellerId) {
  if (typeof paymentId !== 'string' || !PAYMENT_ID.test(paymentId)) {
    throw new MercadoPagoError(400, 'Identificador do pagamento inválido.');
  }
  const companyId = customerId === undefined ? undefined : await ownedOrderCompany(expectedOrderId, customerId);
  const collector = webhookSellerId == null ? '' : String(webhookSellerId);
  if (marketplaceRequested() && companyId === undefined && !sellerIdPattern.test(collector)) {
    throw new MercadoPagoError(400, 'Conta do vendedor inválida.');
  }
  const config = marketplaceRequested()
    ? await marketplaceSellerAccess(companyId === undefined ? { collector } : { companyId })
    : requireConfig();
  const remote = await mpRequest(config, '/v1/payments/' + paymentId);
  const reference = REFERENCE.exec(remote.external_reference || '');
  const orderId = reference ? Number(reference[1]) : 0;
  if (!orderId || orderId > 2147483647 || String(remote.id) !== paymentId ||
      (expectedOrderId !== undefined && expectedOrderId !== orderId) ||
      remote.live_mode !== config.live || remote.currency_id !== 'BRL' ||
      String(remote.collector_id) !== config.collector) {
    throw new MercadoPagoError(409, 'Este pagamento não corresponde ao pedido.');
  }

  const needsPreference = ['approved', 'refunded', 'charged_back'].includes(remote.status);
  let remotePreference;
  if (needsPreference) {
    const merchantOrderId = String(remote.order?.id || '');
    if (!PAYMENT_ID.test(merchantOrderId)) throw new MercadoPagoError(409, 'Pedido comercial do Mercado Pago inválido.');
    const merchantOrder = await mpRequest(config, '/merchant_orders/' + merchantOrderId);
    if (merchantOrder.external_reference !== orderReference(orderId) ||
        !merchantOrder.payments?.some(payment => String(payment.id) === paymentId)) {
      throw new MercadoPagoError(409, 'Este pagamento não pertence ao pedido comercial.');
    }
    remotePreference = merchantOrder.preference_id;
  }

  return withOrderPayment(orderId, async (client, order, payment) => {
    if ((customerId !== undefined && customerId !== order.customerId) || payment.method !== 'mercado_pago' ||
        (config.companyId !== undefined && config.companyId !== order.companyId) ||
        !payment.attemptedAt || (needsPreference && (!payment.preferenceId || payment.preferenceId !== remotePreference)) ||
        amountInCents(remote.transaction_amount) !== amountInCents(order.valor_total) ||
        (payment.paymentId && payment.paymentId !== paymentId)) {
      throw new MercadoPagoError(409, 'Este pagamento não corresponde ao pedido.');
    }

    if (payment.paymentId &&
        ['refunded', 'charged_back'].includes(remote.status)) {
      await client.query(
        "UPDATE PAGAMENTO SET status_pagamento = 'estornado' WHERE FK_PEDIDO_id_pedido = $1",
        [orderId],
      );
      return { paymentStatus: 'estornado', orderId };
    }

    if (remote.status !== 'approved' || payment.status === 'aprovado') {
      const rejected = payment.status === 'pendente' && ['rejected', 'cancelled'].includes(remote.status);
      return { paymentStatus: rejected ? 'recusado' : payment.status, orderId };
    }
    if (order.status !== 'aguardando_pagamento' || payment.status === 'estornado') {
      throw new MercadoPagoError(409, 'O pedido já está encerrado.');
    }

    await client.query(
      `UPDATE PAGAMENTO SET mercado_pago_payment_id = $1, status_pagamento = 'aprovado',
                            data_hora_pagamento = COALESCE(data_hora_pagamento, CURRENT_TIMESTAMP)
        WHERE FK_PEDIDO_id_pedido = $2`,
      [paymentId, orderId],
    );
    await client.query(
      "UPDATE PEDIDO SET status = 'confirmado', codigo_retirada = COALESCE(codigo_retirada, $2) WHERE id_pedido = $1",
      [orderId, 'RET-' + randomBytes(6).toString('hex').toUpperCase()],
    );
    await client.query(
      `INSERT INTO NOTIFICACAO_EMPRESA (FK_ESTABELECIMENTO_id_empresa, FK_PEDIDO_id_pedido, tipo, mensagem)
       VALUES ($1, $2, 'pedido_recebido', 'Novo pedido recebido e aguardando preparo')
       ON CONFLICT (FK_PEDIDO_id_pedido, tipo) DO NOTHING`,
      [order.companyId, orderId],
    );
    return { paymentStatus: 'aprovado', orderId };
  });
}
