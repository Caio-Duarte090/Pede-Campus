import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const ASAAS_BASE_URL = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3').replace(/\/$/, '');

class AsaasError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

async function asaasRequest(path, options = {}) {
  if (!process.env.ASAAS_API_KEY) throw new AsaasError('Configure ASAAS_API_KEY no arquivo .env do backend.', 503);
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
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

router.post('/pedidos/:orderId/asaas', async (request, response) => {
  const customerId = request.auth?.customerId;
  const orderId = Number(request.params.orderId);
  const method = request.body?.paymentMethod;
  const cpfCnpj = String(request.body?.cpfCnpj || '').replace(/\D/g, '');
  if (!Number.isInteger(customerId) || !Number.isInteger(orderId) || orderId < 1 || !['pix', 'cartao'].includes(method) || (cpfCnpj.length !== 11 && cpfCnpj.length !== 14)) {
    return response.status(400).json({ error: 'Dados de pagamento inválidos.' });
  }

  try {
    const { rows } = await pool.query(`
      SELECT p.id_pedido, p.valor_total, p.status, pg.status_pagamento,
             pg.asaas_payment_id, c.nome, c.email, c.telefone, c.asaas_customer_id
      FROM PEDIDO p
      JOIN CLIENTE c ON c.id_cliente = p.FK_CLIENTE_id_cliente
      JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = p.id_pedido
      WHERE p.id_pedido = $1 AND p.FK_CLIENTE_id_cliente = $2
      LIMIT 1
    `, [orderId, customerId]);
    if (!rows.length) return response.status(404).json({ error: 'Pedido não encontrado.' });
    const order = rows[0];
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
        body: JSON.stringify({ name: order.nome, cpfCnpj, email: order.email, mobilePhone: order.telefone || undefined, externalReference: `cliente-${customerId}` }),
      });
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

    await pool.query(`UPDATE PAGAMENTO SET asaas_payment_id = $1, invoice_url = $2 WHERE FK_PEDIDO_id_pedido = $3`, [charge.id, charge.invoiceUrl || null, orderId]);

    if (method === 'pix') {
      const pix = await asaasRequest(`/payments/${encodeURIComponent(charge.id)}/pixQrCode`);
      return response.status(201).json({ provider: 'asaas', paymentId: charge.id, status: charge.status, pix });
    }
    return response.status(201).json({ provider: 'asaas', paymentId: charge.id, status: charge.status, invoiceUrl: charge.invoiceUrl });
  } catch (error) {
    console.error('Asaas payment integration error:', error.message);
    return response.status(error.status || 502).json({ error: error.message || 'Não foi possível iniciar o pagamento.' });
  }
});

export default router;
