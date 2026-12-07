import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const ASAAS_BASE_URL = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3').replace(/\/$/, '');

class AsaasError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

async function asaasRequest(path, options = {}) {
  if (!process.env.ASAAS_API_KEY || /cole_sua_chave|sua_chave/i.test(process.env.ASAAS_API_KEY)) {
    throw new AsaasError('Configure uma chave válida do Asaas Sandbox em ASAAS_API_KEY no arquivo .env da raiz do projeto e reinicie o backend.', 503);
  }
  const response = await fetch(`${ASAAS_BASE_URL}${path}`, {
    ...options,
    headers: {
      access_token: process.env.ASAAS_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'PedeCampus/1.0',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(60000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.errors?.map((item) => item.description).filter(Boolean).join('; ') || 'O Asaas não conseguiu processar a cobrança.';
    throw new AsaasError(message, response.status >= 500 ? 502 : 400);
  }
  return body;
}

function tomorrowDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function validCpfCnpj(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (/^(\d)\1+$/.test(digits)) return false;
  if (digits.length === 11) {
    const calc = (base, weights) => { const sum = weights.reduce((total, weight, index) => total + Number(base[index]) * weight, 0); const remainder = sum % 11; return remainder < 2 ? 0 : 11 - remainder; };
    const first = calc(digits, [10,9,8,7,6,5,4,3,2]);
    const second = calc(digits, [11,10,9,8,7,6,5,4,3,2]);
    return first === Number(digits[9]) && second === Number(digits[10]);
  }
  if (digits.length === 14) {
    const calc = (base, weights) => { const sum = weights.reduce((total, weight, index) => total + Number(base[index]) * weight, 0); const remainder = sum % 11; return remainder < 2 ? 0 : 11 - remainder; };
    const first = calc(digits, [5,4,3,2,9,8,7,6,5,4,3,2]);
    const second = calc(digits, [6,5,4,3,2,9,8,7,6,5,4,3,2]);
    return first === Number(digits[12]) && second === Number(digits[13]);
  }
  return false;
}

// Diagnóstico seguro: informa se as variáveis e a migration estão presentes,
// sem expor a chave de API nem consultar dados pessoais.
router.get('/asaas/diagnostico', async (_request, response) => {
  const requiredColumns = [
    ['cliente', 'asaas_customer_id'],
    ['pagamento', 'asaas_payment_id'],
    ['pagamento', 'invoice_url'],
  ];

  try {
    const { rows } = await pool.query(`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE (table_name, column_name) IN (
        ('cliente', 'asaas_customer_id'),
        ('pagamento', 'asaas_payment_id'),
        ('pagamento', 'invoice_url')
      )
    `);
    const found = new Set(rows.map((row) => `${row.table_name}.${row.column_name}`));
    const missingColumns = requiredColumns
      .map(([table, column]) => `${table}.${column}`)
      .filter((column) => !found.has(column));
    const apiKeyConfigured = Boolean(
      process.env.ASAAS_API_KEY &&
      !/cole_sua_chave|sua_chave|seu_token/i.test(process.env.ASAAS_API_KEY)
    );
    const webhookTokenConfigured = Boolean(
      process.env.ASAAS_WEBHOOK_TOKEN &&
      !/gere_um_segredo|seu_token/i.test(process.env.ASAAS_WEBHOOK_TOKEN)
    );

    return response.status(200).json({
      database: 'connected',
      migration007: missingColumns.length === 0 ? 'ready' : 'missing_columns',
      missingColumns,
      apiKey: apiKeyConfigured ? 'configured' : 'missing_or_placeholder',
      webhookToken: webhookTokenConfigured ? 'configured' : 'not_configured',
      baseUrl: ASAAS_BASE_URL,
    });
  } catch (error) {
    console.error('Asaas diagnostics failed:', error.message);
    return response.status(503).json({
      database: 'unavailable',
      migration007: 'not_checked',
      apiKey: 'not_checked',
      webhookToken: 'not_checked',
      error: 'Não foi possível consultar o PostgreSQL. Verifique a conexão do banco.',
    });
  }
});

router.post('/pedidos/:orderId/asaas', async (request, response) => {
  const customerId = request.auth?.customerId;
  const orderId = Number(request.params.orderId);
  const cpfCnpj = String(request.body?.cpfCnpj || '').replace(/\D/g, '');
  if (!Number.isInteger(customerId) || !Number.isInteger(orderId) || orderId < 1 || !validCpfCnpj(cpfCnpj)) {
    return response.status(400).json({ error: 'Dados de pagamento inválidos.' });
  }

  try {
    const { rows } = await pool.query(`
      SELECT p.id_pedido, p.valor_total, p.status, pg.status_pagamento,
             pg.asaas_payment_id, pg.forma_pagamento, c.nome, c.email, c.telefone, c.asaas_customer_id
      FROM PEDIDO p
      JOIN CLIENTE c ON c.id_cliente = p.FK_CLIENTE_id_cliente
      JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = p.id_pedido
      WHERE p.id_pedido = $1 AND p.FK_CLIENTE_id_cliente = $2
      LIMIT 1
    `, [orderId, customerId]);
    if (!rows.length) return response.status(404).json({ error: 'Pedido não encontrado.' });
    const order = rows[0];
    const method = String(order.forma_pagamento || '').toLowerCase();
    if (!['pix', 'cartao'].includes(method)) return response.status(409).json({ error: 'Forma de pagamento inválida no pedido.' });
    if (order.status === 'cancelado') return response.status(409).json({ error: 'Este pedido foi cancelado.' });
    if (order.asaas_payment_id) {
      if (method === 'pix') {
        const qr = await asaasRequest(`/payments/${encodeURIComponent(order.asaas_payment_id)}/pixQrCode`);
        return response.json({ provider: 'asaas', paymentId: order.asaas_payment_id, status: order.status_pagamento, pix: qr });
      }
      const payment = await asaasRequest(`/payments/${encodeURIComponent(order.asaas_payment_id)}`);
      return response.json({ provider: 'asaas', paymentId: order.asaas_payment_id, status: order.status_pagamento, invoiceUrl: payment.invoiceUrl });
    }

    let asaasCustomerId = order.asaas_customer_id;
    if (!asaasCustomerId) {
      const customer = await asaasRequest('/customers', {
        method: 'POST',
        body: JSON.stringify({ name: order.nome, cpfCnpj, email: order.email, mobilePhone: order.telefone ? String(order.telefone).replace(/\D/g, '') : undefined, externalReference: `cliente-${customerId}` }),
      });
      if (!customer?.id) throw new AsaasError('O Asaas não retornou o identificador do pagador.', 502);
      asaasCustomerId = customer.id;
      await pool.query('UPDATE CLIENTE SET asaas_customer_id = $1 WHERE id_cliente = $2', [asaasCustomerId, customerId]);
    }

    const billingType = method === 'pix' ? 'PIX' : 'CREDIT_CARD';
    const charge = await asaasRequest('/payments', {
      method: 'POST',
      body: JSON.stringify({
        customer: asaasCustomerId,
        billingType,
        value: Number(order.valor_total),
        dueDate: tomorrowDate(),
        description: `Pedido PedeCampus #${orderId}`,
        externalReference: `pedecampus-pedido-${orderId}`,
      }),
    });

    if (!charge?.id) throw new AsaasError('O Asaas não retornou o identificador da cobrança.', 502);
    if (method === 'cartao' && !charge.invoiceUrl) {
      throw new AsaasError('O Asaas criou a cobrança, mas não retornou a página segura para cadastrar o cartão. Consulte a cobrança no Sandbox antes de tentar novamente.', 502);
    }

    await pool.query(`UPDATE PAGAMENTO SET asaas_payment_id = $1, invoice_url = $2 WHERE FK_PEDIDO_id_pedido = $3`, [charge.id, charge.invoiceUrl || null, orderId]);

    if (method === 'pix') {
      const pix = await asaasRequest(`/payments/${encodeURIComponent(charge.id)}/pixQrCode`);
      return response.status(201).json({ provider: 'asaas', paymentId: charge.id, status: charge.status, pix });
    }
    return response.status(201).json({ provider: 'asaas', paymentId: charge.id, status: charge.status, invoiceUrl: charge.invoiceUrl });
  } catch (error) {
    console.error('Asaas payment integration error:', error.code || error.status || 'unknown', error.message);
    if (error.code === '42703' || error.code === '42P01') {
      return response.status(503).json({
        error: 'O banco ainda não está atualizado para o Asaas. Execute database/migrations/007_asaas_payments.sql no banco pedecampus e tente novamente.',
      });
    }
    if (error.name === 'TypeError' || error.name === 'TimeoutError') {
      return response.status(502).json({
        error: 'Não foi possível conectar ao Asaas. Confira a internet, ASAAS_BASE_URL e a chave do Sandbox no arquivo .env.',
      });
    }
    return response.status(error.status || 502).json({ error: error.message || 'Não foi possível iniciar o pagamento.' });
  }
});

export default router;
