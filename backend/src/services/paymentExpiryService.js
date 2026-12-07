import { pool } from '../db/pool.js';

async function cancelAsaasCharge(paymentId) {
  const base = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3').replace(/\/$/, '');
  const response = await fetch(`${base}/payments/${encodeURIComponent(paymentId)}`, {
    method: 'DELETE', headers: { access_token: process.env.ASAAS_API_KEY, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok && response.status !== 404) throw new Error(`Asaas charge cancellation failed (${response.status})`);
}

export async function expirePendingPayments() {
  const client = await pool.connect();
  let externalCancellations = [];
  try {
    await client.query('BEGIN');
    const lock = await client.query("SELECT pg_try_advisory_xact_lock(918273, 445566) AS locked");
    if (!lock.rows[0].locked) { await client.query('COMMIT'); return; }
    const expired = await client.query(`
      SELECT p.id_pedido, pg.asaas_payment_id, pg.status_pagamento
        FROM PEDIDO p JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido=p.id_pedido
       WHERE p.status = 'aguardando_pagamento'
         AND (
           pg.status_pagamento IN ('cancelado', 'vencido')
           OR (
             pg.status_pagamento = 'pendente'
             AND p.data_hora_pedido <= CURRENT_TIMESTAMP -
                 CASE WHEN UPPER(pg.forma_pagamento) = 'PIX'
                   THEN INTERVAL '10 minutes' ELSE INTERVAL '30 minutes' END
           )
         )
       ORDER BY p.data_hora_pedido FOR UPDATE OF p, pg SKIP LOCKED
       LIMIT 50
    `);
    for (const order of expired.rows) {
      const lines = await client.query(`SELECT FK_PRODUTO_id_produto AS product_id, quantidade FROM ITEM_PEDIDO WHERE FK_PEDIDO_id_pedido=$1 ORDER BY FK_PRODUTO_id_produto`, [order.id_pedido]);
      for (const line of lines.rows) {
        const stock = await client.query(`UPDATE PRODUTO SET qtd_estoque=qtd_estoque+$1 WHERE id_produto=$2 RETURNING qtd_estoque`, [line.quantidade, line.product_id]);
        if (stock.rowCount) await client.query(`INSERT INTO ESTOQUE (quantidade_atual,data_atualizacao,tipo_entrada_saida,FK_PRODUTO_id_produto,observacao) VALUES ($1,CURRENT_DATE,'entrada',$2,'Devolução automática por expiração do pagamento')`, [stock.rows[0].qtd_estoque, line.product_id]);
      }
      await client.query(`UPDATE PEDIDO SET status='cancelado', status_preparo='cancelado' WHERE id_pedido=$1`, [order.id_pedido]);
      await client.query(`UPDATE PAGAMENTO SET status_pagamento='cancelado' WHERE FK_PEDIDO_id_pedido=$1 AND status_pagamento='pendente'`, [order.id_pedido]);
      await client.query(`INSERT INTO PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido,status_preparo,ator_tipo,ator_id) VALUES ($1,'cancelado','sistema',NULL)`, [order.id_pedido]);
      if (order.asaas_payment_id && order.status_pagamento !== 'cancelado') {
        await client.query(
          'UPDATE PAGAMENTO SET asaas_cancel_after = CURRENT_TIMESTAMP WHERE FK_PEDIDO_id_pedido = $1',
          [order.id_pedido],
        );
      }
    }
    if (process.env.ASAAS_API_KEY) {
      const due = await client.query(`
        WITH pending AS (
          SELECT id_pagamento
          FROM PAGAMENTO
          WHERE asaas_cancel_after <= CURRENT_TIMESTAMP AND asaas_payment_id IS NOT NULL
          ORDER BY asaas_cancel_after, id_pagamento
          LIMIT 10 FOR UPDATE SKIP LOCKED
        )
        UPDATE PAGAMENTO pg
        SET asaas_cancel_after = CURRENT_TIMESTAMP + INTERVAL '5 minutes'
        FROM pending
        WHERE pg.id_pagamento = pending.id_pagamento
        RETURNING pg.asaas_payment_id
      `);
      externalCancellations = due.rows;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
  for (const { asaas_payment_id: paymentId } of externalCancellations) {
    try {
      await cancelAsaasCharge(paymentId);
      await pool.query('UPDATE PAGAMENTO SET asaas_cancel_after = NULL WHERE asaas_payment_id = $1', [paymentId]);
    } catch (error) {
      console.error('Could not cancel expired Asaas payment:', error.message);
    }
  }
}

export function startPaymentExpiryJob() {
  const run = () => expirePendingPayments().catch((error) => console.error('Payment expiry job failed:', error.message));
  run();
  const timer = setInterval(run, 60_000);
  timer.unref?.();
  return timer;
}
