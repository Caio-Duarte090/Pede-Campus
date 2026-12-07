import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const ASAAS_BASE_URL = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3').replace(/\/$/, '');
const CHARGE_LOCK_NAMESPACE = 918274;
const MAX_ID = 2147483647;
const DEFINITIVE_REJECTIONS = new Set([400, 401, 403, 422]);

class AsaasError extends Error {
  constructor(message, status = 502, upstreamStatus) {
    super(message);
    this.status = status;
    this.upstreamStatus = upstreamStatus;
  }
}

function isConfigured(value) {
  return Boolean(value && !/cole_sua_chave|sua_chave|gere_um_segredo|seu_token/i.test(value));
}

async function asaasRequest(path, options = {}) {
  if (!isConfigured(process.env.ASAAS_API_KEY)) {
    throw new AsaasError('Configure ASAAS_API_KEY no arquivo .env e reinicie o backend.', 503);
  }

  const response = await fetch(ASAAS_BASE_URL + path, {
    ...options,
    headers: {
      access_token: process.env.ASAAS_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'PedeCampus/1.0',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const invalid = response.status === 400;
    throw new AsaasError(
      invalid ? 'O Asaas rejeitou os dados do pagamento.' : 'O Asaas não conseguiu processar a cobrança.',
      invalid ? 400 : 502,
      response.status,
    );
  }
  return response.json();
}

function tomorrowDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const { year, month, day } = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + 1));
  return date.toISOString().slice(0, 10);
}

function validCpfCnpj(digits) {
  if (/^(\d)\1+$/.test(digits)) return false;
  const check = (weights) => {
    const sum = weights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0);
    const remainder = sum % 11;
    return (remainder < 2 ? 0 : 11 - remainder) === Number(digits[weights.length]);
  };
  if (digits.length === 11) return check([10, 9, 8, 7, 6, 5, 4, 3, 2]) && check([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (digits.length === 14) return check([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) && check([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return false;
}

async function withTransaction(client, operation) {
  await client.query('BEGIN');
  try {
    const result = await operation();
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function withOrderLock(orderId, operation) {
  const client = await pool.connect();
  let locked = false;
  let lockChecked = false;
  let releaseError;
  try {
    // Keep the lock across the commit that makes the creation attempt durable.
    // A slow provider response must not park concurrent retries in the pool.
    const { rows: [lock] } = await client.query(
      'SELECT pg_try_advisory_lock($1, $2) AS locked',
      [CHARGE_LOCK_NAMESPACE, orderId],
    );
    locked = lock.locked;
    lockChecked = true;
    if (!locked) throw new AsaasError('Este pagamento está sendo processado. Tente novamente em instantes.', 409);
    return await operation(client);
  } catch (error) {
    if (!lockChecked) releaseError = error;
    throw error;
  } finally {
    if (locked) {
      try {
        const { rows: [unlock] } = await client.query(
          'SELECT pg_advisory_unlock($1, $2) AS unlocked',
          [CHARGE_LOCK_NAMESPACE, orderId],
        );
        if (!unlock.unlocked) releaseError = new Error('Order payment lock was lost');
      } catch (error) {
        releaseError = error;
      }
    }
    client.release(releaseError);
  }
}

async function lockOrder(client, orderId, customerId) {
  const { rows: [order] } = await client.query(
    `SELECT status, valor_total,
            data_hora_pedido <= clock_timestamp()::timestamp - INTERVAL '10 minutes' AS pix_expired,
            data_hora_pedido <= clock_timestamp()::timestamp - INTERVAL '30 minutes' AS card_expired
       FROM PEDIDO
      WHERE id_pedido = $1 AND FK_CLIENTE_id_cliente = $2
      FOR UPDATE`,
    [orderId, customerId],
  );
  if (!order) throw new AsaasError('Pedido não encontrado.', 404);

  const { rows: [payment] } = await client.query(
    'SELECT forma_pagamento, status_pagamento, asaas_payment_id, invoice_url, asaas_charge_attempted_at FROM PAGAMENTO WHERE FK_PEDIDO_id_pedido = $1 FOR UPDATE',
    [orderId],
  );
  const method = String(payment?.forma_pagamento || '').toLowerCase();
  if (!['pix', 'cartao'].includes(method)) throw new AsaasError('Forma de pagamento inválida no pedido.', 409);
  const expired = method === 'pix' ? order.pix_expired : order.card_expired;
  if (order.status !== 'aguardando_pagamento' || payment.status_pagamento !== 'pendente' || expired) {
    throw new AsaasError('Este pedido não está mais aguardando pagamento.', 409);
  }
  return { ...payment, method, value: order.valor_total };
}

async function findByReference(resource, reference) {
  const list = await asaasRequest('/' + resource + '?externalReference=' + encodeURIComponent(reference) + '&limit=2');
  if (!Array.isArray(list?.data)) throw new AsaasError('O Asaas não retornou o resultado da conciliação.');
  if (list.hasMore || list.data.length > 1 ||
      (list.data.length === 1 && (!list.data[0]?.id || list.data[0].externalReference !== reference))) {
    throw new AsaasError('O vínculo no Asaas precisa ser conciliado antes de prosseguir.', 409);
  }
  return list.data[0];
}

async function resolveCustomer(client, customerId, cpfCnpj) {
  const { rows: [customer] } = await client.query(
    'SELECT asaas_customer_id, nome, email, telefone FROM CLIENTE WHERE id_cliente = $1 FOR UPDATE',
    [customerId],
  );
  if (customer.asaas_customer_id) return customer.asaas_customer_id;

  const externalReference = 'cliente-' + customerId;
  let remote = await findByReference('customers', externalReference);
  if (remote && String(remote.cpfCnpj || '').replace(/\D/g, '') !== cpfCnpj) {
    throw new AsaasError('O cadastro do pagador precisa ser conciliado no Asaas.', 409);
  }
  remote ??= await asaasRequest('/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: customer.nome,
      cpfCnpj,
      email: customer.email,
      mobilePhone: customer.telefone?.replace(/\D/g, ''),
      externalReference,
    }),
  });
  if (!remote?.id) throw new AsaasError('O Asaas não retornou o identificador do pagador.');
  await client.query('UPDATE CLIENTE SET asaas_customer_id = $1 WHERE id_cliente = $2', [remote.id, customerId]);
  return remote.id;
}

async function storeCharge(client, orderId, charge) {
  await client.query(
    'UPDATE PAGAMENTO SET asaas_payment_id = $1, invoice_url = $2 WHERE FK_PEDIDO_id_pedido = $3',
    [charge.id, charge.invoiceUrl || null, orderId],
  );
}

async function getOrCreateCharge(client, orderId, customerId, cpfCnpj) {
  const externalReference = 'pedecampus-pedido-' + orderId;
  const order = await withTransaction(client, async () => {
    const locked = await lockOrder(client, orderId, customerId);
    if (locked.asaas_payment_id) return locked;

    const customer = await resolveCustomer(client, customerId, cpfCnpj);
    const billingType = locked.method === 'pix' ? 'PIX' : 'CREDIT_CARD';
    const existing = await findByReference('payments', externalReference);
    if (existing) {
      if (existing.customer !== customer || existing.billingType !== billingType ||
          existing.value == null || Math.round(Number(existing.value) * 100) !== Math.round(Number(locked.value) * 100)) {
        throw new AsaasError('A cobrança no Asaas possui dados divergentes e precisa ser conciliada.', 409);
      }
      await storeCharge(client, orderId, existing);
      return { ...locked, asaas_payment_id: existing.id, invoice_url: existing.invoiceUrl };
    }
    if (locked.asaas_charge_attempted_at) {
      throw new AsaasError('Há uma tentativa de cobrança em conciliação. Tente novamente após a confirmação do Asaas.', 409);
    }
    await client.query(
      'UPDATE PAGAMENTO SET asaas_charge_attempted_at = CURRENT_TIMESTAMP WHERE FK_PEDIDO_id_pedido = $1',
      [orderId],
    );
    return { ...locked, customer, billingType };
  });

  if (order.asaas_payment_id) return order;
  const result = await withTransaction(client, async () => {
    const current = await lockOrder(client, orderId, customerId);
    if (current.asaas_payment_id) return current;
    let charge;
    try {
      charge = await asaasRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customer: order.customer,
          billingType: order.billingType,
          value: Number(current.value),
          dueDate: tomorrowDate(),
          description: 'Pedido PedeCampus #' + orderId,
          externalReference,
        }),
      });
    } catch (error) {
      if (!DEFINITIVE_REJECTIONS.has(error.upstreamStatus)) throw error;
      await client.query(
        'UPDATE PAGAMENTO SET asaas_charge_attempted_at = NULL WHERE FK_PEDIDO_id_pedido = $1',
        [orderId],
      );
      return { rejected: error };
    }
    if (!charge?.id) throw new AsaasError('O Asaas não retornou o identificador da cobrança.');
    await storeCharge(client, orderId, charge);
    return {
      method: current.method,
      asaas_payment_id: charge.id,
      invoice_url: charge.invoiceUrl,
      status_pagamento: charge.status,
      created: true,
    };
  });
  if (result.rejected) throw result.rejected;
  return result;
}

router.get('/asaas/diagnostico', async (_request, response) => {
  const columns007 = ['cliente.asaas_customer_id', 'pagamento.asaas_payment_id', 'pagamento.invoice_url'];
  const columns009 = ['pagamento.asaas_charge_attempted_at', 'pagamento.asaas_cancel_after'];
  try {
    const { rows } = await pool.query(
      'SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = ANY(current_schemas(false)) AND table_name IN ($1, $2)',
      ['cliente', 'pagamento'],
    );
    const found = new Set(rows.map(({ table_name, column_name }) => table_name + '.' + column_name));
    return response.json({
      database: 'connected',
      migration007: columns007.every((column) => found.has(column)) ? 'ready' : 'missing_columns',
      migration009: columns009.every((column) => found.has(column)) ? 'ready' : 'missing_columns',
      missingColumns: [...columns007, ...columns009].filter((column) => !found.has(column)),
      apiKey: isConfigured(process.env.ASAAS_API_KEY) ? 'configured' : 'missing_or_placeholder',
      webhookToken: isConfigured(process.env.ASAAS_WEBHOOK_TOKEN) ? 'configured' : 'not_configured',
      baseUrl: ASAAS_BASE_URL,
    });
  } catch {
    return response.status(503).json({
      database: 'unavailable',
      migration007: 'not_checked',
      migration009: 'not_checked',
      apiKey: 'not_checked',
      webhookToken: 'not_checked',
      error: 'Não foi possível consultar o PostgreSQL.',
    });
  }
});

router.post('/pedidos/:orderId/asaas', async (request, response) => {
  const customerId = request.auth?.customerId;
  const orderId = Number(request.params.orderId);
  const cpfCnpj = String(request.body?.cpfCnpj || '').replace(/\D/g, '');
  if (!Number.isInteger(customerId) || customerId < 1 || customerId > MAX_ID) {
    return response.status(401).json({ error: 'Entre na sua conta para iniciar o pagamento.' });
  }
  if (!Number.isInteger(orderId) || orderId < 1 || orderId > MAX_ID || !validCpfCnpj(cpfCnpj)) {
    return response.status(400).json({ error: 'Dados de pagamento inválidos.' });
  }

  try {
    const payment = await withOrderLock(orderId, (client) => getOrCreateCharge(client, orderId, customerId, cpfCnpj));
    const paymentId = payment.asaas_payment_id;
    const path = '/payments/' + encodeURIComponent(paymentId);
    const result = { provider: 'asaas', paymentId, status: payment.status_pagamento };
    if (payment.method === 'pix') {
      result.pix = await asaasRequest(path + '/pixQrCode');
    } else {
      result.invoiceUrl = payment.invoice_url || (await asaasRequest(path)).invoiceUrl;
      if (!result.invoiceUrl) throw new AsaasError('A página de pagamento com cartão ainda não está disponível.');
    }
    return response.status(payment.created ? 201 : 200).json(result);
  } catch (error) {
    console.error('Asaas payment request failed:', error.code || error.upstreamStatus || error.name);
    if (error.code === '42703' || error.code === '42P01') {
      return response.status(503).json({ error: 'Atualize as migrations 007 e 009 do Asaas no PostgreSQL.' });
    }
    if (error instanceof AsaasError) return response.status(error.status).json({ error: error.message });
    return response.status(502).json({ error: 'Não foi possível iniciar o pagamento. Tente novamente.' });
  }
});

export default router;
