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
class OrderRecoveryUnavailable extends Error {}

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

async function requestLateRefund(orderId, paymentId) {
  const client = await pool.connect();
  let locked = false;
  let releaseError;
  try {
    const { rows: [lock] } = await client.query('SELECT pg_try_advisory_lock(918275, $1) AS locked', [orderId]);
    locked = lock.locked;
    if (!locked) return false;

    const { rows: [payment] } = await client.query(
      'SELECT status_pagamento FROM PAGAMENTO WHERE asaas_payment_id = $1',
      [paymentId],
    );
    if (!payment || ['estornado', 'estorno_pendente'].includes(payment.status_pagamento)) return false;

    await refundLatePayment(paymentId);
    await client.query(
      `UPDATE PAGAMENTO SET status_pagamento = 'estorno_pendente', asaas_cancel_after = NULL
        WHERE asaas_payment_id = $1 AND status_pagamento <> 'estornado'`,
      [paymentId],
    );
    return true;
  } catch (error) {
    if (!locked) releaseError = error;
    throw error;
  } finally {
    if (locked) {
      try {
        await client.query('SELECT pg_advisory_unlock(918275, $1)', [orderId]);
      } catch (error) {
        releaseError = error;
      }
    }
    client.release(releaseError);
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
      throw new OrderRecoveryUnavailable(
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
  const payment = request.body?.payment || {};
  const paymentId = payment.id;

  if (typeof event !== 'string' || typeof paymentId !== 'string' || !paymentId) {
    return response.status(200).json({ received: true });
  }

  let lateRefundOrderId;
  let recoveredOrder = false;

  try {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // A webhook can arrive after the POST timed out, before the caller could
      // persist the provider id. Reconcile only a durable attempt and only when
      // every provider-side identity/value attribute agrees with our order.
      const externalReference = payment.externalReference;
      const referenceMatch = typeof externalReference === 'string' && /^pedecampus-pedido-([1-9]\d{0,9})$/.exec(externalReference);
      const referencedOrderId = referenceMatch ? Number(referenceMatch[1]) : 0;
      if (referencedOrderId > 0 && referencedOrderId <= 2147483647 &&
          payment.customer && payment.billingType && payment.value != null) {
        const candidate = await client.query(
          `SELECT p.id_pedido AS order_id, p.valor_total, c.asaas_customer_id,
                  pg.forma_pagamento, pg.asaas_payment_id
             FROM PEDIDO p
             JOIN CLIENTE c ON c.id_cliente = p.FK_CLIENTE_id_cliente
             JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = p.id_pedido
            WHERE p.id_pedido = $1
              AND pg.asaas_charge_attempted_at IS NOT NULL
              AND pg.asaas_payment_id IS NULL
            ORDER BY p.id_pedido
            LIMIT 1
            FOR UPDATE OF p`,
          [referencedOrderId],
        );
        if (candidate.rowCount) {
          const row = candidate.rows[0];
          const expectedMethod = { pix: 'PIX', cartao: 'CREDIT_CARD' }[String(row.forma_pagamento).toLowerCase()];
          const sameValue = Math.round(Number(row.valor_total) * 100) === Math.round(Number(payment.value) * 100);
          if (externalReference === `pedecampus-pedido-${row.order_id}`
            && row.asaas_customer_id === payment.customer
            && expectedMethod === String(payment.billingType).toUpperCase()
            && sameValue) {
            await client.query('SELECT 1 FROM PAGAMENTO WHERE FK_PEDIDO_id_pedido = $1 FOR UPDATE', [row.order_id]);
            await client.query('UPDATE PAGAMENTO SET asaas_payment_id = $1, invoice_url = $2 WHERE FK_PEDIDO_id_pedido = $3 AND asaas_payment_id IS NULL', [paymentId, payment.invoiceUrl || null, row.order_id]);
          }
        }
      }

      const found = await client.query(
        `SELECT p.id_pedido AS order_id, p.status AS order_status
           FROM PEDIDO p
          WHERE EXISTS (SELECT 1 FROM PAGAMENTO pg
                         WHERE pg.FK_PEDIDO_id_pedido = p.id_pedido
                           AND pg.asaas_payment_id = $1)
          FOR UPDATE`,
        [paymentId],
      );
      if (found.rowCount) {
        const paymentRow = await client.query(
          `SELECT status_pagamento AS payment_status
             FROM PAGAMENTO
            WHERE FK_PEDIDO_id_pedido = $1
            FOR UPDATE`,
          [found.rows[0].order_id],
        );
        found.rows[0].payment_status = paymentRow.rows[0]?.payment_status;
      }

      if (found.rowCount) {
        const {
          order_id: orderId,
          order_status: orderStatus,
          payment_status: paymentStatus,
        } = found.rows[0];

        if (paidEvents.has(event)) {
          if (orderStatus === 'cancelado') {
            const alreadyRefunding = ['estornado', 'estorno_pendente'].includes(paymentStatus);
            if (!alreadyRefunding && isRecoverableOrder(orderId)) {
              await client.query('SAVEPOINT recover_order');
              try {
                recoveredOrder = await recoverPaidCanceledOrder(client, orderId, paymentId);
              } catch (error) {
                if (!(error instanceof OrderRecoveryUnavailable)) throw error;
                await client.query('ROLLBACK TO SAVEPOINT recover_order');
              }
              await client.query('RELEASE SAVEPOINT recover_order');
            }
            if (!alreadyRefunding && !recoveredOrder) lateRefundOrderId = orderId;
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
        } else if (event === 'PAYMENT_REFUNDED' && orderStatus === 'cancelado') {
          await client.query(
            `UPDATE PAGAMENTO
                SET status_pagamento = 'estornado', asaas_cancel_after = NULL
              WHERE asaas_payment_id = $1`,
            [paymentId],
          );
        } else if (canceledEvents.has(event)) {
          await client.query(
            `UPDATE PAGAMENTO
                SET status_pagamento = 'cancelado', asaas_cancel_after = NULL
              WHERE asaas_payment_id = $1
                AND status_pagamento NOT IN ('aprovado', 'estornado', 'estorno_pendente')`,
            [paymentId],
          );
        } else if (event === 'PAYMENT_OVERDUE') {
          await client.query(
            `UPDATE PAGAMENTO
                SET status_pagamento = 'vencido'
              WHERE asaas_payment_id = $1
                AND status_pagamento NOT IN ('aprovado', 'estornado', 'estorno_pendente', 'cancelado')`,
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

    const refunded = lateRefundOrderId ? await requestLateRefund(lateRefundOrderId, paymentId) : false;

    return response.status(200).json({
      received: true,
      refunded,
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
