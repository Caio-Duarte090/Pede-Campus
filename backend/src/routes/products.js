
import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router({ mergeParams: true });

const MAX_INT = 2147483647;
const MAX_PRICE_CENTS = 9999999999;

function getCompanyId(request) {
  const value = request.params.empresaId;

  if (!/^[1-9]\d*$/.test(value)) return null;

  const id = Number(value);

  return Number.isSafeInteger(id) && id <= MAX_INT ? id : null;
}


function canManage(request, response, companyId) {
  if (request.auth?.role !== 'company' || request.auth.companyId !== companyId) {
    response.status(403).json({ error: 'Acesso permitido somente à própria loja.' });
    return false;
  }
  return true;
}

function getProductId(request) {
  const value = request.params.productId;

  if (!/^[1-9]\d*$/.test(value)) return null;

  const id = Number(value);

  return Number.isSafeInteger(id) && id <= MAX_INT ? id : null;
}

function validateProduct(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const price = body.unitPriceCents;

  if (
    !name ||
    name.length > 100 ||
    description.length > 255 ||
    !category ||
    category.length > 100 ||
    !Number.isSafeInteger(price) ||
    price < 0 ||
    price > MAX_PRICE_CENTS
  ) {
    return null;
  }

  return {
    name,
    description,
    category,
    price: (price / 100).toFixed(2),
  };
}

function serializeProduct(row) {
  const unitPriceCents = Number(row.unitPriceCents);

  if (!Number.isSafeInteger(unitPriceCents)) {
    throw new Error('Invalid product price');
  }

  return {
    productId: row.productId,
    name: row.name,
    description: row.description ?? '',
    category: row.category?.trim() || 'Outros',
    unitPriceCents,
    stockQuantity: Math.max(Number(row.stockQuantity) || 0, 0),
    companyId: row.companyId,
    companyName: row.companyName ?? '',
    expiryDate: row.expiryDate || null,
    ...(row.active !== undefined ? { active: row.active } : {}),
  };
}

const SELECT_PRODUCTS = `
  SELECT
    e.id_empresa AS "companyId",
    e.nome AS "companyName",
    p.id_produto AS "productId",
    p.nome AS name,
    p.descricao AS description,
    p.categoria AS category,
    (p.preco_base * 100)::bigint AS "unitPriceCents",
    GREATEST(COALESCE(p.qtd_estoque, 0), 0) AS "stockQuantity",
    p.ativo AS active,
    p.data_validade AS "expiryDate"
  FROM ESTABELECIMENTO e
  LEFT JOIN PRODUTO p
    ON p.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
`;

async function listProducts(companyId, includeInactive) {
  const result = await pool.query(
    `${SELECT_PRODUCTS}
      WHERE e.id_empresa = $1
      ${includeInactive ? '' : 'AND p.ativo = TRUE'}
      ORDER BY p.id_produto`,
    [companyId],
  );

  if (result.rows.length === 0) return null;

  return result.rows
    .filter((row) => row.productId !== null)
    .filter((row) => row.name?.trim() && row.unitPriceCents !== null)
    .map(serializeProduct);
}

// Consulta pública do cardápio: somente produtos ativos.
router.get('/', async (request, response) => {
  const companyId = getCompanyId(request);

  if (!companyId) {
    response.status(400).json({ error: 'Invalid request' });
    return;
  }

  try {
    const products = await listProducts(companyId, false);

    if (products === null) {
      const company = await pool.query(
        'SELECT id_empresa FROM ESTABELECIMENTO WHERE id_empresa = $1',
        [companyId],
      );

      if (!company.rowCount) {
        response.status(404).json({ error: 'Company not found' });
        return;
      }
    }

    response.status(200).json(products ?? []);
  } catch {
    console.error('Product catalog request failed');
    response.status(500).json({ error: 'Unable to retrieve products' });
  }
});

// Consulta para gerenciamento: inclui produtos inativos.
router.get('/gerenciamento', async (request, response) => {
  const companyId = getCompanyId(request);

  if (!companyId) {
    response.status(400).json({ error: 'Invalid request' });
    return;
  }
  if (!canManage(request, response, companyId)) return;

  try {
    const products = await listProducts(companyId, true);

    if (products === null) {
      const company = await pool.query(
        'SELECT id_empresa FROM ESTABELECIMENTO WHERE id_empresa = $1',
        [companyId],
      );

      if (!company.rowCount) {
        response.status(404).json({ error: 'Company not found' });
        return;
      }
    }

    response.status(200).json(products ?? []);
  } catch {
    console.error('Product management request failed');
    response.status(500).json({ error: 'Unable to retrieve products' });
  }
});

// Cadastro de produto.
router.post('/', async (request, response) => {
  const companyId = getCompanyId(request);
  const product = validateProduct(request.body);
  const stock = request.body?.stockQuantity ?? 0;

  if (
    !companyId ||
    !product ||
    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > MAX_INT
  ) {
    response.status(400).json({ error: 'Invalid product data' });
    return;
  }

  if (!canManage(request, response, companyId)) return;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const company = await client.query(
      'SELECT id_empresa FROM ESTABELECIMENTO WHERE id_empresa = $1',
      [companyId],
    );

    if (!company.rowCount) {
      await client.query('ROLLBACK');
      response.status(404).json({ error: 'Company not found' });
      return;
    }

    const inserted = await client.query(
      `INSERT INTO PRODUTO (
        nome, descricao, categoria, preco_base,
        qtd_estoque, FK_ESTABELECIMENTO_id_empresa, ativo
      )
      VALUES ($1, $2, $3, $4, $5, $6, TRUE)
      RETURNING id_produto`,
      [
        product.name,
        product.description,
        product.category,
        product.price,
        stock,
        companyId,
      ],
    );

    const productId = inserted.rows[0].id_produto;

    if (stock > 0) {
      await client.query(
        `INSERT INTO ESTOQUE (
          quantidade_atual, data_atualizacao,
          tipo_entrada_saida, FK_PRODUTO_id_produto
        )
        VALUES ($1, CURRENT_DATE, 'entrada', $2)`,
        [stock, productId],
      );
    }

    await client.query('COMMIT');

    response.status(201).json({
      message: 'Product created successfully',
      productId,
    });
  } catch {
    await client.query('ROLLBACK');
    console.error('Product creation failed');
    response.status(500).json({ error: 'Unable to create product' });
  } finally {
    client.release();
  }
});

// Edição dos dados do produto.
router.put('/:productId', async (request, response) => {
  const companyId = getCompanyId(request);
  const productId = getProductId(request);
  const product = validateProduct(request.body);

  if (!companyId || !productId || !product) {
    response.status(400).json({ error: 'Invalid product data' });
    return;
  }
  if (!canManage(request, response, companyId)) return;

  try {
    const result = await pool.query(
      `UPDATE PRODUTO
          SET nome = $1,
              descricao = $2,
              categoria = $3,
              preco_base = $4
        WHERE id_produto = $5
          AND FK_ESTABELECIMENTO_id_empresa = $6
      RETURNING id_produto`,
      [
        product.name,
        product.description,
        product.category,
        product.price,
        productId,
        companyId,
      ],
    );

    if (!result.rowCount) {
      response.status(404).json({ error: 'Product not found' });
      return;
    }

    response.status(200).json({ message: 'Product updated successfully' });
  } catch {
    console.error('Product update failed');
    response.status(500).json({ error: 'Unable to update product' });
  }
});

// Ativação ou desativação do produto.
router.patch('/:productId/status', async (request, response) => {
  const companyId = getCompanyId(request);
  const productId = getProductId(request);
  const { active } = request.body ?? {};

  if (!companyId || !productId || typeof active !== 'boolean') {
    response.status(400).json({ error: 'Invalid request' });
    return;
  }
  if (!canManage(request, response, companyId)) return;

  try {
    const result = await pool.query(
      `UPDATE PRODUTO
          SET ativo = $1
        WHERE id_produto = $2
          AND FK_ESTABELECIMENTO_id_empresa = $3
      RETURNING id_produto`,
      [active, productId, companyId],
    );

    if (!result.rowCount) {
      response.status(404).json({ error: 'Product not found' });
      return;
    }

    response.status(200).json({
      message: active ? 'Product activated' : 'Product deactivated',
    });
  } catch {
    console.error('Product status update failed');
    response.status(500).json({ error: 'Unable to update product status' });
  }
});


// Ajuste manual de estoque e validade: somente a própria loja pode alterar.
router.patch('/:productId/estoque', async (request, response) => {
  const companyId = getCompanyId(request); const productId = getProductId(request);
  const quantity = request.body?.quantity; const expiryDate = request.body?.expiryDate || null;
  if (!companyId || !productId || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_INT || (expiryDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate))) return response.status(400).json({ error: 'Informe quantidade e validade válidas.' });
  if (!canManage(request, response, companyId)) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(`UPDATE PRODUTO SET qtd_estoque=$1, data_validade=$2 WHERE id_produto=$3 AND FK_ESTABELECIMENTO_id_empresa=$4 RETURNING qtd_estoque AS quantity, data_validade AS "expiryDate"`, [quantity, expiryDate, productId, companyId]);
    if (!updated.rowCount) { await client.query('ROLLBACK'); return response.status(404).json({ error: 'Produto não encontrado.' }); }
    await client.query(`INSERT INTO ESTOQUE (quantidade_atual,data_atualizacao,tipo_entrada_saida,FK_PRODUTO_id_produto,observacao) VALUES ($1,CURRENT_DATE,'ajuste',$2,'Ajuste manual realizado pela loja')`, [quantity, productId]);
    await client.query('COMMIT'); return response.json(updated.rows[0]);
  } catch { await client.query('ROLLBACK'); return response.status(500).json({ error: 'Não foi possível atualizar o estoque.' }); }
  finally { client.release(); }
});


// Consulta os alertas de estoque e validade da própria loja.
router.get('/alertas', async (request, response) => {
  const companyId = getCompanyId(request);

  if (!companyId) {
    return response.status(400).json({
      error: 'Identificação da empresa inválida.',
    });
  }

  if (!canManage(request, response, companyId)) return;

  try {
    const result = await pool.query(
      `SELECT
        id_produto AS "productId",
        nome AS name,
        GREATEST(COALESCE(qtd_estoque, 0), 0) AS "stockQuantity",
        data_validade AS "expiryDate",
        CASE
          WHEN data_validade IS NOT NULL
          THEN data_validade - CURRENT_DATE
          ELSE NULL
        END AS "daysUntilExpiry"
      FROM PRODUTO
      WHERE FK_ESTABELECIMENTO_id_empresa = $1
        AND ativo = TRUE
        AND (
          COALESCE(qtd_estoque, 0) <= 5
          OR data_validade <= CURRENT_DATE + 3
        )
      ORDER BY data_validade ASC NULLS LAST, nome ASC`,
      [companyId],
    );

    const alerts = [];

    for (const product of result.rows) {
      const quantity = Number(product.stockQuantity);
      const days = product.daysUntilExpiry === null
        ? null
        : Number(product.daysUntilExpiry);

      // Alerta de estoque baixo.
      if (quantity <= 5) {
        alerts.push({
          type: 'estoque_baixo',
          message: `Estoque baixo: ${product.name} possui ${quantity} unidade(s).`,
          productId: product.productId,
          productName: product.name,
          stockQuantity: quantity,
        });
      }

      // Alerta de produto vencido.
      if (days !== null && days < 0) {
        alerts.push({
          type: 'vencido',
          message: `Produto vencido: ${product.name}.`,
          productId: product.productId,
          productName: product.name,
          expiryDate: product.expiryDate,
          daysUntilExpiry: days,
        });
      }
      // Alerta de produto próximo do vencimento.
      else if (days !== null && days <= 3) {
        alerts.push({
          type: 'proximo_vencimento',
          message: `Atenção: ${product.name} vence em ${days} dia(s).`,
          productId: product.productId,
          productName: product.name,
          expiryDate: product.expiryDate,
          daysUntilExpiry: days,
        });
      }
    }

    return response.status(200).json({
      total: alerts.length,
      alerts,
    });
  } catch (error) {
    console.error('Stock alerts request failed:', error.message);

    return response.status(500).json({
      error: 'Não foi possível consultar os alertas de estoque.',
    });
  }
});


export default router;
