
import { pool } from '../db/pool.js';

const ACTIVE_PREPARATION_STATUSES = ['recebido', 'em_preparo', 'pronto'];
const MAX_INT = 2147483647;
const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;
const MAX_OFFSET = 100000;

export class CompanyOrderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parsePagination(query = {}) {
  const rawLimit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
  const rawOffset = query.offset === undefined ? 0 : Number(query.offset);

  if (
    !Number.isInteger(rawLimit) ||
    rawLimit < 1 ||
    rawLimit > MAX_LIMIT ||
    !Number.isInteger(rawOffset) ||
    rawOffset < 0 ||
    rawOffset > MAX_OFFSET
  ) {
    throw new CompanyOrderError(400, 'Invalid pagination');
  }

  return { limit: rawLimit, offset: rawOffset };
}

// ======================================================
// INDICADORES DO DASHBOARD DA EMPRESA
// ======================================================

export async function getCompanyDashboardStats({ companyId }) {
  const result = await pool.query(
    `SELECT
       COUNT(*)::int AS "totalOrders",

       COUNT(*) FILTER (
         WHERE p.status_preparo = 'em_preparo'
           AND p.status = 'confirmado'
           AND EXISTS (
             SELECT 1
             FROM PAGAMENTO pg
             WHERE pg.FK_PEDIDO_id_pedido = p.id_pedido
               AND pg.status_pagamento = 'aprovado'
           )
           AND NOT EXISTS (
             SELECT 1
             FROM PAGAMENTO pg
             WHERE pg.FK_PEDIDO_id_pedido = p.id_pedido
               AND pg.status_pagamento IN ('estornado', 'estorno_pendente')
           )
       )::int AS "preparingOrders",

       COALESCE(
         SUM(p.valor_total) FILTER (
           WHERE p.status = 'confirmado'
             AND EXISTS (
               SELECT 1
               FROM PAGAMENTO pg
               WHERE pg.FK_PEDIDO_id_pedido = p.id_pedido
                 AND pg.status_pagamento = 'aprovado'
             )
             AND NOT EXISTS (
               SELECT 1
               FROM PAGAMENTO pg
               WHERE pg.FK_PEDIDO_id_pedido = p.id_pedido
                 AND pg.status_pagamento IN ('estornado', 'estorno_pendente')
             )
         ),
         0
       )::numeric AS "receivedTotal"

     FROM PEDIDO p
     WHERE p.FK_ESTABELECIMENTO_id_empresa = $1`,
    [companyId],
  );

  return result.rows[0];
}

// ======================================================
// LISTAGEM DE PEDIDOS DA EMPRESA
// ======================================================

export async function listCompanyOrders({ companyId, query }) {
  const { limit, offset } = parsePagination(query);

  const result = await pool.query(
    `SELECT p.id_pedido AS "orderId",
            p.codigo_retirada AS "pickupCode",
            p.data_hora_pedido AS "createdAt",
            p.status AS "paymentStatus",
            p.status_preparo AS "preparationStatus",
            p.valor_total AS total,
            p.nome_estabelecimento_snapshot AS "companyName",
            c.nome AS "customerName",
            COALESCE(
              json_agg(json_build_object(
                'productId', ip.FK_PRODUTO_id_produto,
                'name', COALESCE(ip.nome_produto_snapshot, pr.nome),
                'quantity', ip.quantidade,
                'unitPrice', ip.preco_unitario
              ) ORDER BY ip.FK_PRODUTO_id_produto)
              FILTER (WHERE ip.FK_PEDIDO_id_pedido IS NOT NULL),
              '[]'::json
            ) AS items
       FROM PEDIDO p
       JOIN PAGAMENTO pg
         ON pg.FK_PEDIDO_id_pedido = p.id_pedido
        AND pg.status_pagamento = 'aprovado'
       LEFT JOIN CLIENTE c
         ON c.id_cliente = p.FK_CLIENTE_id_cliente
       LEFT JOIN ITEM_PEDIDO ip
         ON ip.FK_PEDIDO_id_pedido = p.id_pedido
       LEFT JOIN PRODUTO pr
         ON pr.id_produto = ip.FK_PRODUTO_id_produto
      WHERE p.FK_ESTABELECIMENTO_id_empresa = $1
        AND p.status_preparo = ANY($2::varchar[])
        AND p.status NOT IN ('cancelado', 'concluido', 'pronto')
      GROUP BY p.id_pedido, c.nome
      ORDER BY p.data_hora_pedido ASC, p.id_pedido ASC
      LIMIT $3 OFFSET $4`,
    [companyId, ACTIVE_PREPARATION_STATUSES, limit, offset],
  );

  return result.rows;
}

// ======================================================
// NOTIFICAÇÕES DA EMPRESA
// ======================================================

export async function listCompanyNotifications({ companyId, query }) {
  const { limit, offset } = parsePagination(query);

  const result = await pool.query(
    `SELECT id_notificacao AS "notificationId",
            FK_PEDIDO_id_pedido AS "orderId",
            tipo AS type,
            mensagem AS message,
            data_hora_criacao AS "createdAt",
            data_hora_lida AS "readAt"
       FROM NOTIFICACAO_EMPRESA
      WHERE FK_ESTABELECIMENTO_id_empresa = $1
      ORDER BY data_hora_criacao DESC, id_notificacao DESC
      LIMIT $2 OFFSET $3`,
    [companyId, limit, offset],
  );

  return result.rows;
}

export async function markCompanyNotificationRead({
  companyId,
  notificationId,
}) {
  const result = await pool.query(
    `UPDATE NOTIFICACAO_EMPRESA
        SET data_hora_lida = COALESCE(data_hora_lida, CURRENT_TIMESTAMP)
      WHERE id_notificacao = $1
        AND FK_ESTABELECIMENTO_id_empresa = $2
      RETURNING id_notificacao AS "notificationId",
                FK_PEDIDO_id_pedido AS "orderId",
                tipo AS type,
                mensagem AS message,
                data_hora_criacao AS "createdAt",
                data_hora_lida AS "readAt"`,
    [notificationId, companyId],
  );

  if (!result.rowCount) {
    throw new CompanyOrderError(404, 'Notification not found');
  }

  return result.rows[0];
}

// ======================================================
// ATUALIZAÇÃO DO STATUS DE PREPARAÇÃO
// ======================================================

export async function updateCompanyOrderPreparation({
  companyId,
  orderId,
  nextStatus,
  actorId,
}) {
  if (!['em_preparo', 'pronto', 'retirado'].includes(nextStatus)) {
    throw new CompanyOrderError(400, 'Invalid preparation status');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const current = await client.query(
      `SELECT
          status,
          status_preparo AS "preparationStatus",
          FK_CLIENTE_id_cliente AS "customerId"
       FROM PEDIDO
       WHERE id_pedido = $1
         AND FK_ESTABELECIMENTO_id_empresa = $2
       FOR UPDATE`,
      [orderId, companyId],
    );

    if (!current.rowCount) {
      throw new CompanyOrderError(404, 'Order not found');
    }

    const {
      status: paymentStatus,
      preparationStatus,
      customerId,
    } = current.rows[0];

    if (paymentStatus !== 'confirmado') {
      throw new CompanyOrderError(409, 'Only paid orders can be prepared');
    }

    if (preparationStatus === nextStatus) {
      await client.query('COMMIT');
      return { orderId, preparationStatus, changed: false };
    }

    const isAllowed =
      (preparationStatus === 'recebido' && nextStatus === 'em_preparo') ||
      (preparationStatus === 'em_preparo' && nextStatus === 'pronto') ||
      (preparationStatus === 'pronto' && nextStatus === 'retirado');

    if (!isAllowed) {
      throw new CompanyOrderError(409, 'Invalid preparation status transition');
    }

    await client.query(
      `UPDATE PEDIDO
       SET status_preparo = $1
       WHERE id_pedido = $2`,
      [nextStatus, orderId],
    );

    await client.query(
      `INSERT INTO PEDIDO_STATUS_HISTORICO
        (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, ator_id)
       VALUES ($1, $2, 'empresa', $3)`,
      [orderId, nextStatus, actorId],
    );

    if (nextStatus === 'retirado') {
      const sealResult = await client.query(
        `INSERT INTO FIDELIDADE_SELO (
           FK_CLIENTE_id_cliente,
           FK_ESTABELECIMENTO_id_empresa,
           FK_PEDIDO_id_pedido
         )
         SELECT $1, $2, $3
         WHERE EXISTS (
           SELECT 1
           FROM FIDELIDADE_PROGRAMA
           WHERE FK_ESTABELECIMENTO_id_empresa = $2
             AND ativo = TRUE
         )
         ON CONFLICT (FK_PEDIDO_id_pedido) DO NOTHING
         RETURNING id_selo`,
        [customerId, companyId, orderId],
      );

      await client.query('COMMIT');

      return {
        orderId,
        preparationStatus: nextStatus,
        changed: true,
        sealGranted: sealResult.rowCount > 0,
      };
    }

    await client.query('COMMIT');

    return {
      orderId,
      preparationStatus: nextStatus,
      changed: true,
      sealGranted: false,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// ======================================================
// HISTÓRICO DE PEDIDOS
// ======================================================

export async function listCompanyOrderHistory({ companyId, query }) {
  const { limit, offset } = parsePagination(query);

  const result = await pool.query(
    `SELECT h.id_status_historico AS "historyId",
            h.FK_PEDIDO_id_pedido AS "orderId",
            p.codigo_retirada AS "pickupCode",
            h.status_preparo AS "preparationStatus",
            h.ator_tipo AS "actorType",
            h.ator_id AS "actorId",
            h.data_hora_status AS "changedAt"
       FROM PEDIDO_STATUS_HISTORICO h
       JOIN PEDIDO p
         ON p.id_pedido = h.FK_PEDIDO_id_pedido
      WHERE p.FK_ESTABELECIMENTO_id_empresa = $1
      ORDER BY h.data_hora_status DESC, h.id_status_historico DESC
      LIMIT $2 OFFSET $3`,
    [companyId, limit, offset],
  );

  return result.rows;
}

// ======================================================
// IDENTIFICAÇÃO E VALIDAÇÃO DA EMPRESA
// ======================================================

export function normalizeCompanyIdentity(request) {
  const companyId = request.auth?.companyId;

  return Number.isInteger(companyId) &&
    companyId > 0 &&
    companyId <= MAX_INT
    ? companyId
    : null;
}

export function normalizeCompanyResourceId(rawId) {
  if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId)) {
    return null;
  }

  const id = Number(rawId);

  return Number.isSafeInteger(id) && id <= MAX_INT ? id : null;
}

export { parsePagination };

// ======================================================
// RECUSA DE PEDIDO PELA EMPRESA
// ======================================================

export async function rejectCompanyOrder({
  companyId,
  orderId,
  actorId,
}) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const order = await client.query(
      `SELECT
          p.status,
          pg.status_pagamento AS payment_status,
          pg.asaas_payment_id
       FROM PEDIDO p
       LEFT JOIN PAGAMENTO pg
         ON pg.FK_PEDIDO_id_pedido = p.id_pedido
       WHERE p.id_pedido = $1
         AND p.FK_ESTABELECIMENTO_id_empresa = $2
       FOR UPDATE OF p, pg`,
      [orderId, companyId],
    );

    if (!order.rowCount) {
      throw new CompanyOrderError(404, 'Order not found');
    }

    if (order.rows[0].status === 'cancelado') {
      throw new CompanyOrderError(409, 'Order already canceled');
    }

    if (
      order.rows[0].status !== 'confirmado' ||
      order.rows[0].payment_status !== 'aprovado'
    ) {
      throw new CompanyOrderError(409, 'Only paid orders can be rejected');
    }

    const lines = await client.query(
      `SELECT
          FK_PRODUTO_id_produto AS product_id,
          quantidade
       FROM ITEM_PEDIDO
       WHERE FK_PEDIDO_id_pedido = $1
       ORDER BY FK_PRODUTO_id_produto`,
      [orderId],
    );

    for (const line of lines.rows) {
      const stock = await client.query(
        `UPDATE PRODUTO
         SET qtd_estoque = qtd_estoque + $1
         WHERE id_produto = $2
         RETURNING qtd_estoque`,
        [line.quantidade, line.product_id],
      );

      if (stock.rowCount) {
        await client.query(
          `INSERT INTO ESTOQUE (
             quantidade_atual,
             data_atualizacao,
             tipo_entrada_saida,
             FK_PRODUTO_id_produto,
             observacao
           )
           VALUES (
             $1,
             CURRENT_DATE,
             'entrada',
             $2,
             'Devolução por recusa do pedido'
           )`,
          [stock.rows[0].qtd_estoque, line.product_id],
        );
      }
    }

    await client.query(
      `UPDATE PEDIDO
       SET status = 'cancelado',
           status_preparo = 'cancelado'
       WHERE id_pedido = $1`,
      [orderId],
    );

    await client.query(
      `UPDATE PAGAMENTO
       SET status_pagamento = 'estorno_pendente'
       WHERE FK_PEDIDO_id_pedido = $1`,
      [orderId],
    );

    await client.query(
      `INSERT INTO PEDIDO_STATUS_HISTORICO (
         FK_PEDIDO_id_pedido,
         status_preparo,
         ator_tipo,
         ator_id
       )
       VALUES ($1, 'cancelado', 'empresa', $2)`,
      [orderId, actorId],
    );

    await client.query('COMMIT');

    return {
      orderId,
      paymentId: order.rows[0].asaas_payment_id,
      refundRequired: Boolean(order.rows[0].asaas_payment_id),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
