import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const paidEvents = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']);
const canceledEvents = new Set(['PAYMENT_DELETED', 'PAYMENT_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED']);

router.post('/', async (request, response) => {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  const received = request.headers['asaas-access-token'];
  if (!expected || !received || received !== expected) return response.status(401).json({ error: 'Unauthorized' });

  const event = request.body?.event;
  const payment = request.body?.payment;
  const paymentId = payment?.id;
  if (!event || !paymentId) return response.status(200).json({ received: true });

  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(`
        SELECT pg.FK_PEDIDO_id_pedido AS order_id
        FROM PAGAMENTO pg WHERE pg.asaas_payment_id = $1 FOR UPDATE
      `, [paymentId]);
      if (found.rowCount) {
        const orderId = found.rows[0].order_id;
        if (paidEvents.has(event)) {
          await client.query(`UPDATE PAGAMENTO SET status_pagamento = 'aprovado', data_hora_pagamento = COALESCE(data_hora_pagamento, CURRENT_TIMESTAMP) WHERE asaas_payment_id = $1`, [paymentId]);
          await client.query(`UPDATE PEDIDO SET status = 'confirmado', codigo_retirada = COALESCE(codigo_retirada, UPPER(SUBSTRING(MD5(RANDOM()::text || id_pedido::text) FROM 1 FOR 6))) WHERE id_pedido = $1 AND status <> 'cancelado'`, [orderId]);
        } else if (canceledEvents.has(event)) {
          await client.query(`UPDATE PAGAMENTO SET status_pagamento = 'cancelado' WHERE asaas_payment_id = $1 AND status_pagamento <> 'aprovado'`, [paymentId]);
        } else if (event === 'PAYMENT_OVERDUE') {
          await client.query(`UPDATE PAGAMENTO SET status_pagamento = 'vencido' WHERE asaas_payment_id = $1 AND status_pagamento <> 'aprovado'`, [paymentId]);
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
    return response.status(200).json({ received: true });
  } catch (error) {
    console.error('Asaas webhook processing failed:', error.message);
    return response.status(500).json({ error: 'Webhook processing failed' });
  }
});

export default router;
