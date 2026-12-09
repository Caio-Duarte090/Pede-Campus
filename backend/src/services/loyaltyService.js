import { randomBytes } from 'node:crypto';
import { pool } from '../db/pool.js';

const MAX_INT = 2147483647;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STORE_BALANCE = `
  (SELECT COUNT(*) FROM FIDELIDADE_SELO s
    JOIN PAGAMENTO pg ON pg.FK_PEDIDO_id_pedido = s.FK_PEDIDO_id_pedido
    WHERE s.FK_CLIENTE_id_cliente = $1 AND s.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
      AND pg.status_pagamento = 'aprovado')
  - (SELECT COALESCE(SUM(r.selos_debitados), 0) FROM FIDELIDADE_RESGATE r
      WHERE r.FK_CLIENTE_id_cliente = $1 AND r.FK_ESTABELECIMENTO_id_empresa = e.id_empresa)
`;

export class LoyaltyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function isPositiveId(value) {
  return Number.isInteger(value) && value > 0 && value <= MAX_INT;
}

export async function getCompanyLoyalty(companyId) {
  const { rows } = await pool.query(
    `SELECT fidelidade_ativa AS enabled, fidelidade_produto_id AS "productId",
            fidelidade_custo AS cost
       FROM ESTABELECIMENTO WHERE id_empresa = $1`,
    [companyId],
  );
  if (!rows.length) throw new LoyaltyError(404, 'Empresa não encontrada.');
  return rows[0];
}

export async function saveCompanyLoyalty(companyId, input) {
  const { enabled, productId = null, cost = null } = input ?? {};
  if (typeof enabled !== 'boolean' ||
      (productId !== null && !isPositiveId(productId)) ||
      (cost !== null && !isPositiveId(cost)) ||
      (enabled && (productId === null || cost === null))) {
    throw new LoyaltyError(400, 'Escolha um produto e informe um custo válido em selos.');
  }
  const { rows } = await pool.query(
    `UPDATE ESTABELECIMENTO e
        SET fidelidade_ativa = $1, fidelidade_produto_id = $2, fidelidade_custo = $3
      WHERE e.id_empresa = $4
        AND ($2::integer IS NULL OR EXISTS (
              SELECT 1 FROM PRODUTO p
               WHERE p.id_produto = $2
                 AND p.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
                 AND (NOT $1 OR p.ativo)
            ))
      RETURNING fidelidade_ativa AS enabled, fidelidade_produto_id AS "productId", fidelidade_custo AS cost`,
    [enabled, productId, cost, companyId],
  );
  if (!rows.length) throw new LoyaltyError(400, 'Selecione um produto ativo da sua loja.');
  return rows[0];
}

export async function listLoyaltyStores(customerId) {
  const { rows } = await pool.query(
    `SELECT e.id_empresa AS "companyId", e.nome AS "companyName", e.fidelidade_ativa AS enabled,
            p.id_produto AS "productId", p.nome AS "productName", e.fidelidade_custo AS cost,
            GREATEST(0, (${STORE_BALANCE}))::integer AS balance,
            COALESCE(e.fidelidade_ativa AND p.ativo AND p.qtd_estoque > 0
              AND (p.data_validade IS NULL OR p.data_validade >= CURRENT_DATE), FALSE) AS available
       FROM ESTABELECIMENTO e
       LEFT JOIN PRODUTO p ON p.id_produto = e.fidelidade_produto_id
                          AND p.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
      ORDER BY e.nome, e.id_empresa`,
    [customerId],
  );
  return rows;
}

export async function redeemLoyalty({ customerId, companyId, idempotencyKey }) {
  if (!isPositiveId(companyId) || typeof idempotencyKey !== 'string' || !UUID.test(idempotencyKey)) {
    throw new LoyaltyError(400, 'Dados de resgate inválidos.');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize resgates da mesma carteira antes de consultar saldo e idempotência.
    await client.query('SELECT pg_advisory_xact_lock($1::integer, -$2::integer)', [customerId, companyId]);
    const replay = await client.query(
      `SELECT p.id_pedido AS "orderId", p.codigo_retirada AS "pickupCode"
         FROM FIDELIDADE_RESGATE r JOIN PEDIDO p ON p.id_pedido = r.FK_PEDIDO_id_pedido
        WHERE r.FK_CLIENTE_id_cliente = $1 AND r.FK_ESTABELECIMENTO_id_empresa = $2
          AND r.idempotency_key = $3`,
      [customerId, companyId, idempotencyKey],
    );
    if (replay.rowCount) {
      await client.query('COMMIT');
      return replay.rows[0];
    }

    const selected = await client.query(
      `SELECT e.nome AS "companyName", e.localizacao_campus AS "pickupLocation",
              e.fidelidade_custo AS cost, p.id_produto AS "productId",
              p.nome AS "productName", COALESCE(p.qtd_estoque, 0) AS stock
         FROM ESTABELECIMENTO e JOIN PRODUTO p
           ON p.id_produto = e.fidelidade_produto_id AND p.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
        WHERE e.id_empresa = $1 AND e.fidelidade_ativa AND p.ativo
          AND (p.data_validade IS NULL OR p.data_validade >= CURRENT_DATE)
        FOR NO KEY UPDATE OF e, p`,
      [companyId],
    );
    const reward = selected.rows[0];
    if (!reward) throw new LoyaltyError(409, 'Esta recompensa não está disponível.');
    if (reward.stock < 1) throw new LoyaltyError(409, 'O produto da recompensa está sem estoque.');

    const funds = await client.query(
      `SELECT (${STORE_BALANCE})::integer AS balance FROM ESTABELECIMENTO e WHERE e.id_empresa = $2`,
      [customerId, companyId],
    );
    if (funds.rows[0].balance < reward.cost) throw new LoyaltyError(409, 'Saldo de selos insuficiente.');

    const stock = await client.query(
      'UPDATE PRODUTO SET qtd_estoque = qtd_estoque - 1 WHERE id_produto = $1 RETURNING qtd_estoque',
      [reward.productId],
    );
    await client.query(
      `INSERT INTO ESTOQUE (quantidade_atual, data_atualizacao, tipo_entrada_saida, FK_PRODUTO_id_produto)
       VALUES ($1, CURRENT_DATE, 'saida', $2)`,
      [stock.rows[0].qtd_estoque, reward.productId],
    );
    const pickupCode = 'RET-' + randomBytes(6).toString('hex').toUpperCase();
    const order = await client.query(
      `INSERT INTO PEDIDO (valor_total, codigo_retirada, data_hora_pedido, status, FK_CLIENTE_id_cliente,
                          FK_ESTABELECIMENTO_id_empresa, nome_estabelecimento_snapshot, local_retirada_snapshot)
       VALUES (0, $1, CURRENT_TIMESTAMP, 'confirmado', $2, $3, $4, $5)
       RETURNING id_pedido AS "orderId", codigo_retirada AS "pickupCode"`,
      [pickupCode, customerId, companyId, reward.companyName, reward.pickupLocation],
    );
    const result = order.rows[0];
    await client.query(
      `INSERT INTO ITEM_PEDIDO (quantidade, preco_unitario, FK_PRODUTO_id_produto, FK_PEDIDO_id_pedido, nome_produto_snapshot)
       VALUES (1, 0, $1, $2, $3)`,
      [reward.productId, result.orderId, reward.productName],
    );
    await client.query(
      `INSERT INTO PAGAMENTO (forma_pagamento, valor, status_pagamento, data_hora_pagamento, FK_PEDIDO_id_pedido)
       VALUES ('fidelidade', 0, 'aprovado', CURRENT_TIMESTAMP, $1)`,
      [result.orderId],
    );
    await client.query(
      `INSERT INTO FIDELIDADE_RESGATE (FK_CLIENTE_id_cliente, FK_ESTABELECIMENTO_id_empresa,
                                       idempotency_key, FK_PEDIDO_id_pedido, selos_debitados)
       VALUES ($1, $2, $3, $4, $5)`,
      [customerId, companyId, idempotencyKey, result.orderId, reward.cost],
    );
    await client.query(
      `INSERT INTO PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, ator_id)
       VALUES ($1, 'recebido', 'cliente', $2)`,
      [result.orderId, customerId],
    );
    await client.query(
      `INSERT INTO NOTIFICACAO_EMPRESA (FK_ESTABELECIMENTO_id_empresa, FK_PEDIDO_id_pedido, tipo, mensagem)
       VALUES ($1, $2, 'pedido_recebido', 'Novo resgate de fidelidade')`,
      [companyId, result.orderId],
    );
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
