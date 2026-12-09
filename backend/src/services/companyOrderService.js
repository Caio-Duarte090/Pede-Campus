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
  if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > MAX_LIMIT ||
      !Number.isInteger(rawOffset) || rawOffset < 0 || rawOffset > MAX_OFFSET) {
    throw new CompanyOrderError(400, 'Invalid pagination');
  }
  return { limit: rawLimit, offset: rawOffset };
}

export async function listCompanyOrders({ companyId, query }) {
  const { limit, offset } = parsePagination(query);
  const result = await pool.query(
    `SELECT p.id_pedido AS "orderId", CASE WHEN pg.status_pagamento='aprovado' AND p.status <> 'cancelado' THEN p.codigo_retirada ELSE NULL END AS "pickupCode",
            p.data_hora_pedido AS "createdAt", p.status, pg.status_pagamento AS "paymentStatus",
            p.status_preparo AS "preparationStatus", p.valor_total AS total,
            p.nome_estabelecimento_snapshot AS "companyName",
            c.nome AS "customerName",
            COALESCE(
              json_agg(json_build_object(
                'productId', ip.FK_PRODUTO_id_produto,
                'name', COALESCE(ip.nome_produto_snapshot, pr.nome),
                'quantity', ip.quantidade,
                'unitPrice', ip.preco_unitario
              ) ORDER BY ip.FK_PRODUTO_id_produto) FILTER (WHERE ip.FK_PEDIDO_id_pedido IS NOT NULL),
              '[]'::json
            ) AS items
       FROM PEDIDO p
       LEFT JOIN CLIENTE c ON c.id_cliente = p.FK_CLIENTE_id_cliente
       LEFT JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = p.id_pedido
       LEFT JOIN ITEM_PEDIDO ip ON ip.FK_PEDIDO_id_pedido = p.id_pedido
       LEFT JOIN PRODUTO pr ON pr.id_produto = ip.FK_PRODUTO_id_produto
      WHERE p.FK_ESTABELECIMENTO_id_empresa = $1
        AND p.status_preparo = ANY($2::varchar[])
        AND (
          pg.status_pagamento IN ('aprovado', 'estornado')
          OR (p.status IN ('aguardando_pagamento', 'pendente') AND p.status_preparo = 'recebido'
            AND pg.status_pagamento IN ('pendente', 'vencido'))
        )
        AND p.status IS DISTINCT FROM 'cancelado'
        AND p.status IS DISTINCT FROM 'concluido'
      GROUP BY p.id_pedido, c.nome, pg.status_pagamento
      ORDER BY p.data_hora_pedido ASC, p.id_pedido ASC
      LIMIT $3 OFFSET $4`,
    [companyId, ACTIVE_PREPARATION_STATUSES, limit, offset],
  );
  return result.rows;
}

export async function listCompanyNotifications({ companyId, query }) {
  const { limit, offset } = parsePagination(query);
  const result = await pool.query(
    `SELECT id_notificacao AS "notificationId", FK_PEDIDO_id_pedido AS "orderId",
            tipo AS type, mensagem AS message, data_hora_criacao AS "createdAt",
            data_hora_lida AS "readAt"
       FROM NOTIFICACAO_EMPRESA
      WHERE FK_ESTABELECIMENTO_id_empresa = $1
      ORDER BY data_hora_criacao DESC, id_notificacao DESC
      LIMIT $2 OFFSET $3`,
    [companyId, limit, offset],
  );
  return result.rows;
}

export async function markCompanyNotificationRead({ companyId, notificationId }) {
  const result = await pool.query(
    `UPDATE NOTIFICACAO_EMPRESA
        SET data_hora_lida = COALESCE(data_hora_lida, CURRENT_TIMESTAMP)
      WHERE id_notificacao = $1 AND FK_ESTABELECIMENTO_id_empresa = $2
      RETURNING id_notificacao AS "notificationId", FK_PEDIDO_id_pedido AS "orderId",
                tipo AS type, mensagem AS message, data_hora_criacao AS "createdAt",
                data_hora_lida AS "readAt"`,
    [notificationId, companyId],
  );
  if (!result.rowCount) throw new CompanyOrderError(404, 'Notification not found');
  return result.rows[0];
}

export async function updateCompanyOrderPreparation({ companyId, orderId, nextStatus, actorId }) {
  if (!['em_preparo', 'pronto', 'concluido'].includes(nextStatus)) {
    throw new CompanyOrderError(400, 'Invalid preparation status');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT status, status_preparo AS "preparationStatus"
         FROM PEDIDO
        WHERE id_pedido = $1 AND FK_ESTABELECIMENTO_id_empresa = $2
        FOR UPDATE`,
      [orderId, companyId],
    );
    if (!current.rowCount) throw new CompanyOrderError(404, 'Order not found');
    const { status, preparationStatus } = current.rows[0];
    if (status === 'cancelado') throw new CompanyOrderError(409, 'O pedido foi cancelado.');
    if (status === 'concluido' && nextStatus !== 'concluido') {
      throw new CompanyOrderError(409, 'A retirada já foi confirmada.');
    }
    const payment = await client.query(
      `SELECT status_pagamento AS status, forma_pagamento AS method
         FROM PAGAMENTO WHERE FK_PEDIDO_id_pedido = $1 FOR UPDATE`,
      [orderId],
    );
    if (payment.rows[0]?.status !== 'aprovado') {
      throw new CompanyOrderError(409, 'O pedido ainda não tem pagamento aprovado.');
    }
    if (preparationStatus === nextStatus || status === 'concluido') {
      await client.query('COMMIT');
      return { orderId, preparationStatus: nextStatus, changed: false };
    }
    const isAllowed = (preparationStatus === 'recebido' && nextStatus === 'em_preparo') ||
      (preparationStatus === 'em_preparo' && nextStatus === 'pronto') ||
      (preparationStatus === 'pronto' && nextStatus === 'concluido');
    if (!isAllowed) throw new CompanyOrderError(409, 'Invalid preparation status transition');

    const completed = nextStatus === 'concluido';
    await client.query(
      `UPDATE PEDIDO SET status_preparo = $1,
              status = CASE WHEN $3 THEN 'concluido' ELSE status END
        WHERE id_pedido = $2`,
      [nextStatus, orderId, completed],
    );
    await client.query(
      `INSERT INTO PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, ator_id)
       VALUES ($1, $2, 'empresa', $3)`,
      [orderId, nextStatus, actorId],
    );
    if (completed && payment.rows[0].method !== 'fidelidade') {
      await client.query(`INSERT INTO FIDELIDADE_SELO(FK_CLIENTE_id_cliente,FK_ESTABELECIMENTO_id_empresa,FK_PEDIDO_id_pedido)
        SELECT p.FK_CLIENTE_id_cliente,p.FK_ESTABELECIMENTO_id_empresa,p.id_pedido
        FROM PEDIDO p JOIN ESTABELECIMENTO e ON e.id_empresa=p.FK_ESTABELECIMENTO_id_empresa
        WHERE p.id_pedido = $1 AND e.fidelidade_ativa AND p.FK_CLIENTE_id_cliente IS NOT NULL
        ON CONFLICT (FK_PEDIDO_id_pedido) DO NOTHING`, [orderId]);
    }
    await client.query('COMMIT');
    return { orderId, preparationStatus: nextStatus, changed: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listCompanyOrderHistory({ companyId, query }) {
  const { limit, offset } = parsePagination(query);
  const result = await pool.query(
    `SELECT h.id_status_historico AS "historyId", h.FK_PEDIDO_id_pedido AS "orderId",
            CASE WHEN pg.status_pagamento='aprovado' AND p.status <> 'cancelado' THEN p.codigo_retirada ELSE NULL END AS "pickupCode", h.status_preparo AS "preparationStatus",
            h.ator_tipo AS "actorType", h.ator_id AS "actorId",
            h.data_hora_status AS "changedAt"
       FROM PEDIDO_STATUS_HISTORICO h
       JOIN PEDIDO p ON p.id_pedido = h.FK_PEDIDO_id_pedido
       LEFT JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = p.id_pedido
      WHERE p.FK_ESTABELECIMENTO_id_empresa = $1
      ORDER BY h.data_hora_status DESC, h.id_status_historico DESC
      LIMIT $2 OFFSET $3`,
    [companyId, limit, offset],
  );
  return result.rows;
}

export function normalizeCompanyIdentity(request) {
  const companyId = request.auth?.companyId;
  return Number.isInteger(companyId) && companyId > 0 && companyId <= MAX_INT ? companyId : null;
}

export function normalizeCompanyResourceId(rawId) {
  if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId)) return null;
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id <= MAX_INT ? id : null;
}

export { parsePagination };
