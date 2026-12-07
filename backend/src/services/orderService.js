
import { createHash } from 'node:crypto';
import { pool } from '../db/pool.js';

const MAX_INT = 2147483647;
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export class OrderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function centsFromDatabase(value) {
  const cents = BigInt(value);

  if (cents < 0n || cents > MAX_SAFE_BIGINT) {
    throw new Error('Price outside supported range');
  }

  return Number(cents);
}

// Formata os dados do pedido.
// O código de retirada só é disponibilizado após aprovação do pagamento.
function serializeOrder(row, items) {
  const pagamentoAprovado = row.paymentStatus === 'aprovado';

  return {
    orderId: row.orderId,
    pickupCode: pagamentoAprovado ? row.pickupCode : null,
    status: row.status,
    preparationStatus: row.preparationStatus,
    paymentStatus: row.paymentStatus,
    paymentMethod: row.paymentMethod,
    totalCents: centsFromDatabase(row.totalCents),
    companyName: row.companyName,
    pickupLocation: row.pickupLocation ?? '',
    items,
  };
}

// Consulta os dados do pedido.
// Quando customerId é informado, restringe a consulta ao proprietário.
async function loadOrder(client, orderId, customerId = null) {
  const result = await client.query(
    `SELECT
        p.id_pedido AS "orderId",
        p.codigo_retirada AS "pickupCode",
        p.status,
        p.status_preparo AS "preparationStatus",
        (p.valor_total * 100)::bigint::text AS "totalCents",
        COALESCE(p.nome_estabelecimento_snapshot, e.nome) AS "companyName",
        COALESCE(p.local_retirada_snapshot, e.localizacao_campus) AS "pickupLocation",
        pg.forma_pagamento AS "paymentMethod",
        pg.status_pagamento AS "paymentStatus"
     FROM PEDIDO p
     JOIN ESTABELECIMENTO e
       ON e.id_empresa = p.FK_ESTABELECIMENTO_id_empresa
     LEFT JOIN PAGAMENTO pg
       ON pg.FK_PEDIDO_id_pedido = p.id_pedido
     WHERE p.id_pedido = $1
       AND ($2::integer IS NULL OR p.FK_CLIENTE_id_cliente = $2)`,
    [orderId, customerId],
  );

  return result.rows[0];
}

// Consulta os produtos do pedido.
async function loadItems(client, orderId) {
  const result = await client.query(
    `SELECT
        ip.FK_PRODUTO_id_produto AS "productId",
        COALESCE(ip.nome_produto_snapshot, pr.nome) AS name,
        ip.quantidade AS quantity,
        (ip.preco_unitario * 100)::bigint::text AS "unitPriceCents"
     FROM ITEM_PEDIDO ip
     JOIN PRODUTO pr
       ON pr.id_produto = ip.FK_PRODUTO_id_produto
     WHERE ip.FK_PEDIDO_id_pedido = $1
     ORDER BY ip.FK_PRODUTO_id_produto`,
    [orderId],
  );

  return result.rows.map((item) => {
    const unitPriceCents = centsFromDatabase(item.unitPriceCents);

    return {
      ...item,
      unitPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
    };
  });
}

// Consulta os totais de pedidos do cliente autenticado.
export async function getCustomerOrderSummary({ customerId }) {
  const result = await pool.query(
    `SELECT
       COUNT(*) FILTER (
         WHERE LOWER(TRIM(COALESCE(p.status_preparo, '')))
           NOT IN ('retirado', 'retirada', 'cancelado', 'cancelada')
           AND LOWER(TRIM(COALESCE(p.status, '')))
           NOT IN ('retirado', 'retirada', 'cancelado', 'cancelada')
       )::integer AS "inProgress",

       COUNT(*) FILTER (
         WHERE LOWER(TRIM(COALESCE(p.status_preparo, '')))
           IN ('retirado', 'retirada')
           OR LOWER(TRIM(COALESCE(p.status, '')))
           IN ('retirado', 'retirada')
       )::integer AS "retired"

     FROM PEDIDO p
     WHERE p.FK_CLIENTE_id_cliente = $1`,
    [customerId],
  );

  return result.rows[0] || {
    inProgress: 0,
    retired: 0,
  };
}

// Criação de pedido.
export async function createOrder({
  customerId,
  companyId,
  items,
  paymentMethod,
  promotionId,
  idempotencyKey,
  payloadHash,
}) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      'SELECT pg_advisory_xact_lock($1::integer, hashtext($2))',
      [customerId, idempotencyKey],
    );

    const existing = await client.query(
      `SELECT id_pedido, payload_hash
       FROM PEDIDO
       WHERE FK_CLIENTE_id_cliente = $1
         AND idempotency_key = $2
       FOR UPDATE`,
      [customerId, idempotencyKey],
    );

    if (existing.rowCount) {
      if (existing.rows[0].payload_hash !== payloadHash) {
        throw new OrderError(409, 'Idempotency key conflict');
      }

      const orderId = existing.rows[0].id_pedido;
      const row = await loadOrder(client, orderId);
      const responseItems = await loadItems(client, orderId);

      await client.query('COMMIT');

      return {
        replay: true,
        order: serializeOrder(row, responseItems),
      };
    }

    const company = await client.query(
      `SELECT nome, localizacao_campus
       FROM ESTABELECIMENTO
       WHERE id_empresa = $1`,
      [companyId],
    );

    if (!company.rowCount) {
      throw new OrderError(404, 'Store not found');
    }

    const ids = items
      .map((item) => item.productId)
      .sort((a, b) => a - b);

    const products = await client.query(
      `SELECT
          id_produto AS "productId",
          nome,
          preco_base AS price,
          qtd_estoque AS stock,
          FK_ESTABELECIMENTO_id_empresa AS "companyId",
          (preco_base * 100)::bigint::text AS "unitPriceCents"
       FROM PRODUTO
       WHERE id_produto = ANY($1::integer[])
       ORDER BY id_produto
       FOR UPDATE`,
      [ids],
    );

    if (products.rowCount !== ids.length) {
      throw new OrderError(404, 'Product not found');
    }

    const byId = new Map(
      products.rows.map((product) => [product.productId, product]),
    );

    let total = 0n;

    const pricedItems = items.map((item) => {
      const product = byId.get(item.productId);

      if (product.companyId !== companyId) {
        throw new OrderError(409, 'Product belongs to another store');
      }

      if (
        !product.nome?.trim() ||
        product.price === null ||
        product.stock === null ||
        product.stock < item.quantity
      ) {
        throw new OrderError(409, 'Insufficient stock or unavailable product');
      }

      if (
        !/^\d+\.\d{2}$/.test(product.price) ||
        BigInt(product.unitPriceCents) < 0n
      ) {
        throw new OrderError(409, 'Product is unavailable');
      }

      const unitPriceCents = centsFromDatabase(product.unitPriceCents);
      const lineTotal = BigInt(unitPriceCents) * BigInt(item.quantity);

      total += lineTotal;

      return {
        ...item,
        name: product.nome,
        unitPriceCents,
        lineTotalCents: Number(lineTotal),
      };
    });

    if (
      total > 9999999999n ||
      total > MAX_SAFE_BIGINT ||
      pricedItems.some((item) => !Number.isSafeInteger(item.lineTotalCents))
    ) {
      throw new OrderError(400, 'Order total exceeds supported range');
    }

    let discountCents = 0n;

    if (promotionId !== null) {
      const promotion = await client.query(
        `SELECT percentual_desconto AS discount
         FROM PROMOCAO
         WHERE id_promocao = $1
           AND FK_ESTABELECIMENTO_id_empresa = $2
           AND ativo = TRUE
           AND CURRENT_DATE BETWEEN data_inicio AND data_fim
         FOR UPDATE`,
        [promotionId, companyId],
      );

      if (!promotion.rowCount) {
        throw new OrderError(409, 'Promotion is no longer available');
      }

      const discountBasis = BigInt(
        Math.round(Number(promotion.rows[0].discount) * 100),
      );

      discountCents = (total * discountBasis + 5000n) / 10000n;

      if (discountCents > total) {
        discountCents = total;
      }
    }

    const subtotalCents = total;
    total -= discountCents;

    // O código será definido depois que o banco gerar o ID do pedido.
    const inserted = await client.query(
      `INSERT INTO PEDIDO (
          valor_total,
          codigo_retirada,
          data_hora_pedido,
          status,
          FK_CLIENTE_id_cliente,
          FK_ESTABELECIMENTO_id_empresa,
          FK_PROMOCAO_id_promocao,
          idempotency_key,
          payload_hash,
          nome_estabelecimento_snapshot,
          local_retirada_snapshot,
          status_preparo
       )
       VALUES (
          $1::numeric / 100,
          NULL,
          CURRENT_TIMESTAMP,
          'aguardando_pagamento',
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          'recebido'
       )
       RETURNING id_pedido`,
      [
        total.toString(),
        customerId,
        companyId,
        promotionId,
        idempotencyKey,
        payloadHash,
        company.rows[0].nome,
        company.rows[0].localizacao_campus,
      ],
    );

    const orderId = inserted.rows[0].id_pedido;

    // Gera o código curto usando o ID real do pedido.
    const pickupCode = `A-${String(orderId).padStart(3, '0')}`;

    await client.query(
      `UPDATE PEDIDO
          SET codigo_retirada = $2
        WHERE id_pedido = $1`,
      [orderId, pickupCode],
    );

    for (const item of pricedItems) {
      const stockUpdate = await client.query(
        `UPDATE PRODUTO
         SET qtd_estoque = qtd_estoque - $1
         WHERE id_produto = $2
         RETURNING qtd_estoque`,
        [item.quantity, item.productId],
      );

      await client.query(
        `INSERT INTO ESTOQUE (
            quantidade_atual,
            data_atualizacao,
            tipo_entrada_saida,
            FK_PRODUTO_id_produto
         )
         VALUES ($1, CURRENT_DATE, 'saida', $2)`,
        [stockUpdate.rows[0].qtd_estoque, item.productId],
      );

      await client.query(
        `INSERT INTO ITEM_PEDIDO (
            quantidade,
            preco_unitario,
            FK_PRODUTO_id_produto,
            FK_PEDIDO_id_pedido,
            nome_produto_snapshot
         )
         VALUES ($1, $2::numeric / 100, $3, $4, $5)`,
        [
          item.quantity,
          item.unitPriceCents,
          item.productId,
          orderId,
          item.name,
        ],
      );
    }

    await client.query(
      `INSERT INTO PEDIDO_STATUS_HISTORICO (
          FK_PEDIDO_id_pedido,
          status_preparo,
          ator_tipo,
          ator_id
       )
       VALUES ($1, 'recebido', 'cliente', $2)`,
      [orderId, customerId],
    );

    await client.query(
      `INSERT INTO PAGAMENTO (
          forma_pagamento,
          valor,
          status_pagamento,
          FK_PEDIDO_id_pedido
       )
       VALUES ($1, $2::numeric / 100, 'pendente', $3)`,
      [paymentMethod, total.toString(), orderId],
    );

    await client.query('COMMIT');

    return {
      replay: false,
      order: {
        orderId,
        pickupCode: null,
        status: 'aguardando_pagamento',
        preparationStatus: 'recebido',
        paymentStatus: 'pendente',
        totalCents: Number(total),
        subtotalCents: Number(subtotalCents),
        discountCents: Number(discountCents),
        promotionId,
        companyName: company.rows[0].nome,
        pickupLocation: company.rows[0].localizacao_campus ?? '',
        paymentMethod,
        items: pricedItems,
      },
    };
  } catch (error) {
    await client.query('ROLLBACK');

    if (
      error.code === '23505' &&
      error.constraint === 'pedido_customer_idempotency_key_unique'
    ) {
      const winner = await client.query(
        `SELECT id_pedido, payload_hash
         FROM PEDIDO
         WHERE FK_CLIENTE_id_cliente = $1
           AND idempotency_key = $2`,
        [customerId, idempotencyKey],
      );

      if (
        winner.rowCount &&
        winner.rows[0].payload_hash === payloadHash
      ) {
        const orderId = winner.rows[0].id_pedido;
        const row = await loadOrder(client, orderId);
        const responseItems = await loadItems(client, orderId);

        return {
          replay: true,
          order: serializeOrder(row, responseItems),
        };
      }

      throw new OrderError(409, 'Idempotency key conflict');
    }

    throw error;
  } finally {
    client.release();
  }
}

// Consultar um pedido específico do cliente autenticado.
export async function getOrder({ customerId, orderId }) {
  const client = await pool.connect();

  try {
    const row = await loadOrder(client, orderId, customerId);

    if (!row) {
      throw new OrderError(404, 'Order not found');
    }

    const items = await loadItems(client, orderId);

    return serializeOrder(row, items);
  } finally {
    client.release();
  }
}

// Cancelamento de pedido.
export async function cancelOrder({ customerId, orderId }) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const order = await client.query(
      `SELECT
          status,
          status_preparo AS "preparationStatus"
       FROM PEDIDO
       WHERE id_pedido = $1
         AND FK_CLIENTE_id_cliente = $2
       FOR UPDATE`,
      [orderId, customerId],
    );

    if (!order.rowCount) {
      throw new OrderError(404, 'Order not found');
    }

    if (order.rows[0].status === 'cancelado') {
      await client.query('COMMIT');

      return {
        orderId,
        status: 'cancelado',
      };
    }

    if (
      order.rows[0].status !== 'aguardando_pagamento' ||
      order.rows[0].preparationStatus !== 'recebido'
    ) {
      throw new OrderError(
        409,
        'Order cannot be cancelled after preparation has started',
      );
    }

    const lines = await client.query(
      `SELECT
          FK_PRODUTO_id_produto AS "productId",
          quantidade
       FROM ITEM_PEDIDO
       WHERE FK_PEDIDO_id_pedido = $1
       ORDER BY FK_PRODUTO_id_produto`,
      [orderId],
    );

    const ids = lines.rows.map((line) => line.productId);

    await client.query(
      `SELECT id_produto
       FROM PRODUTO
       WHERE id_produto = ANY($1::integer[])
       ORDER BY id_produto
       FOR UPDATE`,
      [ids],
    );

    for (const line of lines.rows) {
      const stockUpdate = await client.query(
        `UPDATE PRODUTO
         SET qtd_estoque = qtd_estoque + $1
         WHERE id_produto = $2
         RETURNING qtd_estoque`,
        [line.quantidade, line.productId],
      );

      await client.query(
        `INSERT INTO ESTOQUE (
            quantidade_atual,
            data_atualizacao,
            tipo_entrada_saida,
            FK_PRODUTO_id_produto
         )
         VALUES ($1, CURRENT_DATE, 'entrada', $2)`,
        [stockUpdate.rows[0].qtd_estoque, line.productId],
      );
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
       SET status_pagamento = 'cancelado'
       WHERE FK_PEDIDO_id_pedido = $1
         AND status_pagamento = 'pendente'`,
      [orderId],
    );

    await client.query(
      `INSERT INTO PEDIDO_STATUS_HISTORICO (
          FK_PEDIDO_id_pedido,
          status_preparo,
          ator_tipo,
          ator_id
       )
       VALUES ($1, 'cancelado', 'cliente', $2)`,
      [orderId, customerId],
    );

    await client.query('COMMIT');

    return {
      orderId,
      status: 'cancelado',
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Validação e normalização dos dados recebidos do frontend.
export function normalizeOrderInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new OrderError(400, 'Invalid request');
  }

  const {
    companyId,
    items,
    idempotencyKey,
    paymentMethod,
    promotionId = null,
  } = body;

  if (
    !Number.isInteger(companyId) ||
    companyId < 1 ||
    companyId > MAX_INT ||
    !Array.isArray(items) ||
    items.length < 1 ||
    items.length > 100 ||
    typeof idempotencyKey !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey) ||
    !['pix', 'cartao'].includes(paymentMethod) ||
    !(promotionId === null || (Number.isInteger(promotionId) && promotionId > 0 && promotionId <= MAX_INT))
  ) {
    throw new OrderError(400, 'Invalid request');
  }

  const counts = new Map();

  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      !Number.isInteger(item.productId) ||
      item.productId < 1 ||
      item.productId > MAX_INT ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_INT
    ) {
      throw new OrderError(400, 'Invalid request');
    }

    const total = (counts.get(item.productId) ?? 0) + item.quantity;

    if (total > MAX_INT) {
      throw new OrderError(400, 'Invalid request');
    }

    counts.set(item.productId, total);
  }

  const normalizedItems = [...counts]
    .map(([productId, quantity]) => ({
      productId,
      quantity,
    }))
    .sort((a, b) => a.productId - b.productId);

  const canonical = JSON.stringify({
    companyId,
    items: normalizedItems,
    paymentMethod,
    promotionId,
  });

  const payloadHash = createHash('sha256')
    .update(canonical)
    .digest('hex');

  return {
    companyId,
    items: normalizedItems,
    paymentMethod,
    promotionId,
    idempotencyKey: idempotencyKey.toLowerCase(),
    payloadHash,
  };
}
