import { randomBytes, timingSafeEqual } from 'node:crypto';
import { pool } from '../db/pool.js';
import { minimumAsaasPixCents, minimumAsaasPixMessage } from './asaasPixPolicy.js';

const sandboxUrl = 'https://api-sandbox.asaas.com/v3';
const invoiceHosts = new Set(['sandbox.asaas.com', 'sandbox.asaas.com.br']);
const types = { pix: 'PIX', cartao: 'CREDIT_CARD' };
const methods = new Set(Object.keys(types));
const paid = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH']);
const reversed = new Set(['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS',
  'CHARGEBACK', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL']);
const paymentIdPattern = /^pay_[A-Za-z0-9_-]{1,75}$/;

export class AsaasError extends Error {
  constructor(status, message, remoteStatus) {
    super(message);
    this.status = status;
    this.remoteStatus = remoteStatus;
  }
}

export function isAsaasSandboxEnabled() {
  const configuredUrl = (process.env.ASAAS_BASE_URL || sandboxUrl).replace(/\/$/, '');
  return configuredUrl === sandboxUrl && Boolean(process.env.ASAAS_API_KEY?.trim());
}

async function asaasRequest(path, body, method = body ? 'POST' : 'GET') {
  if (!isAsaasSandboxEnabled()) throw new AsaasError(503, 'O pagamento de teste está indisponível no momento.');
  let response;
  try {
    response = await fetch(sandboxUrl + path, {
      method,
      headers: { access_token: process.env.ASAAS_API_KEY.trim(), 'User-Agent': 'PedeCampus/1.0',
        'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
  } catch {
    throw new AsaasError(502, 'O Asaas Sandbox não respondeu. Tente consultar o pedido novamente.');
  }
  if (!response.ok) {
    const message = response.status === 400 || response.status === 422
      ? 'O Asaas Sandbox recusou os dados da cobrança de teste. Revise os dados e tente novamente.'
      : 'O Asaas Sandbox não conseguiu processar o pedido.';
    throw new AsaasError(response.status === 400 || response.status === 422 ? 400 : 502, message, response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new AsaasError(502, 'O Asaas Sandbox retornou uma resposta inválida.');
  }
}

const orderSnapshot = `SELECT p.id_pedido, p.valor_total, p.status, p.FK_ESTABELECIMENTO_id_empresa AS company_id,
    pg.forma_pagamento, pg.status_pagamento, pg.asaas_payment_id, pg.asaas_checkout_attempted_at,
    pg.asaas_external_reference, c.id_cliente, c.nome, c.asaas_customer_id
  FROM PEDIDO p JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = p.id_pedido
  JOIN CLIENTE c ON c.id_cliente = p.FK_CLIENTE_id_cliente
  WHERE p.id_pedido = $1 AND ($2::integer IS NULL OR p.FK_CLIENTE_id_cliente = $2)`;

async function withOrderLock(orderId, customerId, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id_pedido FROM PEDIDO WHERE id_pedido = $1 AND ($2::integer IS NULL OR FK_CLIENTE_id_cliente = $2) FOR UPDATE', [orderId, customerId]);
    const { rows: [order] } = await client.query(orderSnapshot, [orderId, customerId]);
    if (!order) throw new AsaasError(404, 'Pedido não encontrado.');
    const result = await operation(client, order);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function readMoney(value) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0')) : null;
}

function checkedInvoice(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && invoiceHosts.has(url.hostname) && !url.port && !url.username && !url.password &&
        url.pathname.startsWith('/i/')) return url.href;
  } catch {
    // Only hosted Sandbox invoices can be displayed.
  }
  return null;
}

async function getSandboxCustomer(order, cpfCnpj) {
  if (order.asaas_customer_id) return order.asaas_customer_id;
  const query = new URLSearchParams({ cpfCnpj, externalReference: 'cliente-' + order.id_cliente, limit: '2' });
  const existing = await asaasRequest('/customers?' + query);
  const customer = existing.data?.find(entry => entry.cpfCnpj === cpfCnpj &&
    entry.externalReference === 'cliente-' + order.id_cliente) || await asaasRequest('/customers', {
    name: order.nome, cpfCnpj, notificationDisabled: true, externalReference: 'cliente-' + order.id_cliente,
  });
  if (!/^cus_[\w-]{1,75}$/.test(customer.id || '')) throw new AsaasError(502, 'O Asaas Sandbox não identificou o pagador.');
  const { rows: [saved] } = await pool.query(
    'UPDATE CLIENTE SET asaas_customer_id = COALESCE(asaas_customer_id, $1) WHERE id_cliente = $2 RETURNING asaas_customer_id',
    [customer.id, order.id_cliente],
  );
  return saved.asaas_customer_id;
}

function matchesCharge(order, charge, paymentId) {
  const expectedValue = readMoney(order.valor_total);
  return paymentIdPattern.test(charge?.id || '') && (!paymentId || charge.id === paymentId) &&
    charge.externalReference === (order.asaas_external_reference || 'pedecampus-pedido-' + order.id_pedido) &&
    Boolean(order.asaas_customer_id) && charge.customer === order.asaas_customer_id &&
    charge.billingType === types[order.forma_pagamento] && expectedValue !== null && expectedValue > 0n &&
    readMoney(charge.value) === expectedValue;
}

async function saveCharge(orderId, customerId, charge) {
  return withOrderLock(orderId, customerId, async (client, order) => {
    if (!matchesCharge(order, charge, order.asaas_payment_id)) throw new AsaasError(409, 'A cobrança não corresponde ao pedido.');
    const invoiceUrl = checkedInvoice(charge.invoiceUrl);
    await client.query(
      'UPDATE PAGAMENTO SET asaas_payment_id = $1, invoice_url = COALESCE($2, invoice_url) WHERE FK_PEDIDO_id_pedido = $3',
      [charge.id, invoiceUrl, orderId],
    );
    const remoteStatus = charge.deleted === true && !paid.has(charge.status) && !reversed.has(charge.status)
      ? 'DELETED' : charge.status;
    let status = order.status_pagamento;
    if (reversed.has(remoteStatus)) status = 'estornado';
    else if (paid.has(remoteStatus) && status !== 'estornado') status = 'aprovado';
    else if (remoteStatus === 'DELETED' && status !== 'aprovado' && status !== 'estornado') status = 'cancelado';
    else if (remoteStatus === 'OVERDUE' && status === 'pendente') status = 'vencido';
    if (status === 'estornado' && order.status_pagamento === 'aprovado' && order.status === 'concluido') {
      await client.query('SELECT pg_advisory_xact_lock($1::integer, -$2::integer)', [order.id_cliente, order.company_id]);
    }
    await client.query(
      `UPDATE PAGAMENTO SET status_pagamento = $1::text, asaas_last_status = $2,
          data_hora_pagamento = CASE WHEN $1 = 'aprovado' THEN COALESCE(data_hora_pagamento, CURRENT_TIMESTAMP) ELSE data_hora_pagamento END
        WHERE FK_PEDIDO_id_pedido = $3`,
      [status, remoteStatus || null, orderId],
    );
    if (status === 'aprovado' && order.status !== 'cancelado' && order.status !== 'concluido') {
      await client.query(
        `UPDATE PEDIDO SET status = CASE WHEN status IN ('aguardando_pagamento', 'pendente') THEN 'confirmado' ELSE status END,
          codigo_retirada = COALESCE(codigo_retirada, $2) WHERE id_pedido = $1`,
        [orderId, 'RET-' + randomBytes(6).toString('hex').toUpperCase()],
      );
      await client.query(
        `INSERT INTO NOTIFICACAO_EMPRESA (FK_ESTABELECIMENTO_id_empresa, FK_PEDIDO_id_pedido, tipo, mensagem)
         VALUES ($1, $2, 'pedido_recebido', 'Novo pedido recebido e aguardando preparo')
         ON CONFLICT (FK_PEDIDO_id_pedido, tipo) DO NOTHING`,
        [order.company_id, orderId],
      );
    }
    return { provider: 'asaas', paymentId: charge.id, status, invoiceUrl };
  });
}

export async function createAsaasCheckout({ customerId, orderId, method, cpfCnpj }) {
  if (!isAsaasSandboxEnabled()) throw new AsaasError(503, 'O pagamento de teste está indisponível no momento.');
  if (!methods.has(method)) throw new AsaasError(400, 'Método de pagamento inválido.');
  const document = typeof cpfCnpj === 'string' ? cpfCnpj.replace(/\D/g, '') : '';
  const order = await withOrderLock(orderId, customerId, async (client, current) => {
    if (current.forma_pagamento !== method) throw new AsaasError(409, 'O método informado é diferente do método do pedido.');
    if (!['aguardando_pagamento', 'pendente'].includes(current.status) ||
        ['aprovado', 'estornado', 'cancelado'].includes(current.status_pagamento)) {
      throw new AsaasError(409, 'Este pedido não está aguardando pagamento.');
    }
    if (current.asaas_payment_id || current.asaas_checkout_attempted_at) return current;
    if (method === 'pix' && (readMoney(current.valor_total) ?? 0n) < BigInt(minimumAsaasPixCents)) {
      throw new AsaasError(422, minimumAsaasPixMessage);
    }
    if (!current.asaas_customer_id && ![11, 14].includes(document.length)) throw new AsaasError(400, 'Informe um CPF ou CNPJ de teste válido.');
    if ((readMoney(current.valor_total) ?? 0n) <= 0n) throw new AsaasError(409, 'O valor do pedido não pode ser cobrado.');
    const reference = 'pedecampus-pedido-' + orderId + '-' + randomBytes(12).toString('hex');
    await client.query(
      `UPDATE PAGAMENTO SET asaas_checkout_attempted_at = CURRENT_TIMESTAMP, asaas_external_reference = $1
        WHERE FK_PEDIDO_id_pedido = $2`, [reference, orderId],
    );
    return { ...current, asaas_external_reference: reference, reserved: true };
  });

  let charge;
  if (order.asaas_payment_id) {
    charge = await asaasRequest('/payments/' + encodeURIComponent(order.asaas_payment_id));
  } else if (!order.reserved) {
    const query = new URLSearchParams({ externalReference: order.asaas_external_reference || '', limit: '2' });
    const result = order.asaas_external_reference ? await asaasRequest('/payments?' + query) : null;
    if (result?.data?.length !== 1) throw new AsaasError(409, 'A cobrança ainda está sendo verificada. Consulte o pedido novamente.');
    [charge] = result.data;
  } else {
    let submitted = false;
    try {
      const customer = await getSandboxCustomer(order, document);
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      submitted = true;
      charge = await asaasRequest('/payments', {
        customer, billingType: types[method], value: Number(readMoney(order.valor_total)) / 100,
        dueDate: tomorrow, description: 'Pedido de teste PedeCampus #' + orderId,
        externalReference: order.asaas_external_reference,
      });
    } catch (error) {
      if (!submitted || [400, 401, 403, 404, 422].includes(error.remoteStatus)) {
        await pool.query(
          `UPDATE PAGAMENTO SET asaas_checkout_attempted_at = NULL, asaas_external_reference = NULL
            WHERE FK_PEDIDO_id_pedido = $1 AND asaas_external_reference = $2 AND asaas_payment_id IS NULL`,
          [orderId, order.asaas_external_reference],
        );
      }
      throw error;
    }
  }

  return loadAsaasPaymentDetails({ orderId, customerId, charge, method });
}

async function loadAsaasPaymentDetails({ orderId, customerId, charge, method }) {
  const result = await saveCharge(orderId, customerId, charge);
  if (result.status !== 'pendente') return result;

  if (method === 'pix') {
    const qr = await asaasRequest('/payments/' + encodeURIComponent(charge.id) + '/pixQrCode');
    const encodedImage = typeof qr?.encodedImage === 'string' ? qr.encodedImage.trim() : '';
    const payload = typeof qr?.payload === 'string' ? qr.payload.trim() : '';
    if (!encodedImage.startsWith('iVBORw0KGgo') || !/^000201[\s\S]+6304[0-9a-f]{4}$/i.test(payload)) {
      throw new AsaasError(502, 'O Asaas ainda não disponibilizou o QR Code e o Pix Copia e Cola. Consulte a cobrança novamente.');
    }
    return { ...result, pix: { encodedImage, payload } };
  }

  if (!result.invoiceUrl) throw new AsaasError(502, 'O Asaas não disponibilizou o link de cartão em Sandbox.');
  return result;
}

export async function getExistingAsaasCheckout({ customerId, orderId }) {
  if (!isAsaasSandboxEnabled()) throw new AsaasError(503, 'O pagamento de teste está indisponível no momento.');

  const { rows: [order] } = await pool.query(orderSnapshot, [orderId, customerId]);
  if (!order || !methods.has(order.forma_pagamento)) throw new AsaasError(404, 'Cobrança não encontrada.');
  if (!['aguardando_pagamento', 'pendente'].includes(order.status) || order.status_pagamento !== 'pendente') {
    return { provider: 'asaas', status: order.status_pagamento };
  }

  if (!paymentIdPattern.test(order.asaas_payment_id || '')) {
    return {
      provider: 'asaas',
      status: order.status_pagamento,
      requiresDocument: !order.asaas_customer_id && !order.asaas_checkout_attempted_at,
    };
  }

  const charge = await asaasRequest('/payments/' + encodeURIComponent(order.asaas_payment_id));
  return loadAsaasPaymentDetails({ orderId, customerId, charge, method: order.forma_pagamento });
}

export async function reconcileAsaasOrderPayment({ orderId, customerId = null, paymentId = null }) {
  if (!isAsaasSandboxEnabled()) return false;
  let id = paymentId;
  if (!id) {
    const { rows: [pending] } = await pool.query(
      `UPDATE PAGAMENTO pg SET asaas_check_started_at = CURRENT_TIMESTAMP
        FROM PEDIDO p WHERE p.id_pedido = $1 AND p.FK_CLIENTE_id_cliente = $2 AND pg.FK_PEDIDO_id_pedido = p.id_pedido
          AND pg.asaas_payment_id IS NOT NULL AND pg.status_pagamento IN ('pendente', 'vencido', 'aprovado')
          AND (pg.asaas_check_started_at IS NULL OR pg.asaas_check_started_at < CURRENT_TIMESTAMP - INTERVAL '5 seconds')
        RETURNING pg.asaas_payment_id`,
      [orderId, customerId],
    );
    id = pending?.asaas_payment_id;
  }
  if (!paymentIdPattern.test(id || '')) return false;
  const charge = await asaasRequest('/payments/' + encodeURIComponent(id));
  await saveCharge(orderId, customerId, charge);
  return true;
}

export async function removeOverdueAsaasCharge({ orderId, customerId }) {
  const { rows: [order] } = await pool.query(orderSnapshot, [orderId, customerId]);
  const id = order?.asaas_payment_id;
  if (order?.status !== 'aguardando_pagamento' || order.status_pagamento !== 'vencido' ||
      !paymentIdPattern.test(id || '')) return;
  const path = '/payments/' + encodeURIComponent(id);
  const charge = await asaasRequest(path);
  if (!matchesCharge(order, charge, id)) throw new AsaasError(409, 'A cobrança não corresponde ao pedido.');
  if (charge.status === 'OVERDUE' && charge.deleted !== true) {
    try {
      await asaasRequest(path, undefined, 'DELETE');
    } catch (error) {
      if (![400, 404].includes(error.remoteStatus)) throw error;
    }
  }
  const verified = await asaasRequest(path);
  const result = await saveCharge(orderId, customerId, verified);
  if (verified.deleted !== true || result.status !== 'cancelado') {
    throw new AsaasError(409, 'O Asaas ainda não confirmou o cancelamento da cobrança.');
  }
}

export function validWebhookToken(value) {
  const expected = Buffer.from(process.env.ASAAS_WEBHOOK_TOKEN || '');
  const provided = Buffer.from(typeof value === 'string' ? value : '');
  return expected.length >= 32 && expected.length === provided.length && timingSafeEqual(expected, provided);
}
