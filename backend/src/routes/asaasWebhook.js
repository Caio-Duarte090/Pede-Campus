import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { pool } from '../db/pool.js';

const router = Router();

const paidEvents = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']);
const canceledEvents = new Set([
  'PAYMENT_DELETED',
  'PAYMENT_REFUNDED',
  'PAYMENT_CHARGEBACK_REQUESTED',
]);

function safeTokenEqual(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;

  const a = Buffer.from(expected);
  const b = Buffer.from(received);

  return a.length === b.length && timingSafeEqual(a, b);
}

function isRecoverableOrder(orderId) {
  const allowedIds = (process.env.ASAAS_RECOVERABLE_ORDER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  return allowedIds.includes(String(orderId));
}

async function refundLatePayment(paymentId) {
  const key = process.env.ASAAS_API_KEY;

  if (!key) {
    throw new Error('ASAAS_API_KEY não configurada para estorno automático');
  }

  const base = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3')
    .replace(/\/$/, '');

  const response = await fetch(
    `${base}/payments/${encodeURIComponent(paymentId)}/refund`,
    {
      method: 'POST',
      headers: {
        access_token: key,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(30000),
    },
  );

  if (!response.ok) {
    throw new Error(`Asaas refund failed (${response.status})`);
  }
}

async function recoverPaidCanceledOrder(client, orderId, paymentId) {
  const order = await client.query(
    `SELECT id_pedido, status, status_preparo,
            FK_ESTABELECIMENTO_id_empresa AS company_id,
            codigo_retirada
       FROM PEDIDO
      WHERE id_pedido = $1
      FOR UPDATE`,
    [orderId],
  );

  if (!order.rowCount || order.rows[0].status !== 'cancelado') {
    return false;
  }

  const items = await client.query(
    `SELECT FK_PRODUTO_id_produto AS product_id, quantidade
       FROM ITEM_PEDIDO
      WHERE FK_PEDIDO_id_pedido = $1
      ORDER BY FK_PRODUTO_id_produto`,
    [orderId],
  );

  // A expiração já devolveu esses produtos ao estoque.
  // Na recuperação, descontamos novamente, dentro da mesma transação.
  for (const item of items.rows) {
    const stock = await client.query(
      `UPDATE PRODUTO
          SET qtd_estoque = qtd_estoque - $1
        WHERE id_produto = $2
          AND qtd_estoque >= $1
        RETURNING qtd_estoque`,
      [item.quantidade, item.product_id],
    );

    if (!stock.rowCount) {
      throw new Error(
        `Estoque insuficiente para recuperar o pedido ${orderId}, produto ${item.product_id}`,
      );
    }

    await client.query(
      `INSERT INTO ESTOQUE
        (quantidade_atual, data_atualizacao, tipo_entrada_saida,
         FK_PRODUTO_id_produto, observacao)
       VALUES ($1, CURRENT_DATE, 'saida', $2, $3)`,
      [
        stock.rows[0].qtd_estoque,
        item.product_id,
        `Baixa de estoque por recuperação do pedido ${orderId}`,
      ],
    );
  }

  await client.query(
    `UPDATE PAGAMENTO
        SET status_pagamento = 'aprovado',
            data_hora_pagamento = COALESCE(data_hora_pagamento, CURRENT_TIMESTAMP)
      WHERE asaas_payment_id = $1`,
    [paymentId],
  );

  // Preserva o código de retirada original do pedido.
  await client.query(
    `UPDATE PEDIDO
        SET status = 'confirmado',
            status_preparo = 'recebido'
      WHERE id_pedido = $1`,
    [orderId],
  );

  await client.query(
    `INSERT INTO PEDIDO_STATUS_HISTORICO
      (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, ator_id)
     VALUES ($1, 'recebido', 'sistema', NULL)`,
    [orderId],
  );

  await client.query(
    `INSERT INTO NOTIFICACAO_EMPRESA
      (FK_ESTABELECIMENTO_id_empresa, FK_PEDIDO_id_pedido, tipo, mensagem)
     SELECT FK_ESTABELECIMENTO_id_empresa, id_pedido,
            'pedido_recebido', 'Pedido pago recuperado e aguardando preparo'
       FROM PEDIDO
      WHERE id_pedido = $1
     ON CONFLICT (FK_PEDIDO_id_pedido, tipo) DO NOTHING`,
    [orderId],
  );

  return true;
}

router.post('/', async (request, response) => {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  const received = request.headers['asaas-access-token'];

  if (!safeTokenEqual(expected, received)) {
    return response.status(401).json({ error: 'Unauthorized' });
  }

  const event = request.body?.event;
  const paymentId = request.body?.payment?.id;

  if (!event || !paymentId) {
    return response.status(200).json({ received: true });
  }

  let shouldRefundLatePayment = false;
  let recoveredOrder = false;

  try {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const found = await client.query(
        `SELECT pg.FK_PEDIDO_id_pedido AS order_id,
                p.status AS order_status,
                pg.status_pagamento AS payment_status
           FROM PAGAMENTO pg
           JOIN PEDIDO p ON p.id_pedido = pg.FK_PEDIDO_id_pedido
          WHERE pg.asaas_payment_id = $1
          FOR UPDATE OF pg, p`,
        [paymentId],
      );

      if (found.rowCount) {
        const {
          order_id: orderId,
          order_status: orderStatus,
          payment_status: paymentStatus,
        } = found.rows[0];

        if (paidEvents.has(event)) {
          if (orderStatus === 'cancelado') {
            if (isRecoverableOrder(orderId)) {
              recoveredOrder = await recoverPaidCanceledOrder(
                client,
                orderId,
                paymentId,
              );
            } else {
              shouldRefundLatePayment = true;
            }
          } else if (paymentStatus !== 'aprovado') {
            await client.query(
              `UPDATE PAGAMENTO
                  SET status_pagamento = 'aprovado',
                      data_hora_pagamento = COALESCE(data_hora_pagamento, CURRENT_TIMESTAMP)
                WHERE asaas_payment_id = $1`,
              [paymentId],
            );

            const code = `A-${String(orderId).padStart(3, '0')}`;

            await client.query(
              `UPDATE PEDIDO
                  SET status = 'confirmado',
                      codigo_retirada = COALESCE(codigo_retirada, $2)
                WHERE id_pedido = $1`,
              [orderId, code],
            );

            await client.query(
              `INSERT INTO NOTIFICACAO_EMPRESA
                (FK_ESTABELECIMENTO_id_empresa, FK_PEDIDO_id_pedido, tipo, mensagem)
               SELECT FK_ESTABELECIMENTO_id_empresa, id_pedido,
                      'pedido_recebido', 'Novo pedido pago, aguardando preparo'
                 FROM PEDIDO
                WHERE id_pedido = $1
               ON CONFLICT (FK_PEDIDO_id_pedido, tipo) DO NOTHING`,
              [orderId],
            );
          }
        } else if (canceledEvents.has(event)) {
          await client.query(
            `UPDATE PAGAMENTO
                SET status_pagamento = 'cancelado'
              WHERE asaas_payment_id = $1
                AND status_pagamento <> 'aprovado'`,
            [paymentId],
          );
        } else if (event === 'PAYMENT_OVERDUE') {
          await client.query(
            `UPDATE PAGAMENTO
                SET status_pagamento = 'vencido'
              WHERE asaas_payment_id = $1
                AND status_pagamento <> 'aprovado'`,
            [paymentId],
          );
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    if (shouldRefundLatePayment) {
      await refundLatePayment(paymentId);
    }

    return response.status(200).json({
      received: true,
      refunded: shouldRefundLatePayment,
      recovered: recoveredOrder,
    });
  } catch (error) {
    console.error('Asaas webhook processing failed:', error.message);

    return response.status(500).json({
      error: 'Webhook processing failed',
    });
  }
});

export default router;