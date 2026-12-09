
import { randomUUID } from 'node:crypto';
import { json, Router } from 'express';
import { pool } from '../db/pool.js';
import { isCalendarDate } from '../services/calendarDate.js';
import { normalizeProductPhoto } from '../services/productPhoto.js';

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

const parseProductJson = json({ limit: '2800kb', inflate: false });

function readProductChanges(request, response, next) {
  const companyId = getCompanyId(request);
  if (!companyId) return response.status(400).json({ error: 'Loja inválida.' });
  if (!canManage(request, response, companyId)) return;
  request.productPhotoBody = true;
  return parseProductJson(request, response, next);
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
  const imagePath = body.imagePath;

  if (
    !name ||
    name.length > 100 ||
    description.length > 255 ||
    !category ||
    category.length > 100 ||
    (imagePath != null && (typeof imagePath !== 'string' || !/^\/fotos-cardapio\/[a-z0-9-]{1,64}\.jpg$/.test(imagePath))) ||
    (body.imageBase64 !== undefined && imagePath !== undefined) ||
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
    imagePath,
    imageBase64: body.imageBase64,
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
    imagePath: row.imageVersion
      ? `/api/estabelecimentos/${row.companyId}/produtos/${row.productId}/foto?versao=${row.imageVersion}`
      : row.imagePath ?? null,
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
    p.imagem_path AS "imagePath",
    p.imagem_versao AS "imageVersion",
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
      ${includeInactive ? '' : 'AND p.ativo = TRUE AND (p.data_validade IS NULL OR p.data_validade >= CURRENT_DATE)'}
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

// Fotos enviadas podem ser vistas no cardápio ou pela própria loja.
router.get('/:productId/foto', async (request, response) => {
  const companyId = getCompanyId(request);
  const productId = getProductId(request);
  const version = request.query.versao;
  const canPreview = request.auth?.role === 'company' && request.auth.companyId === companyId;

  response.set('Cache-Control', 'private, no-store');
  if (!companyId || !productId || typeof version !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(version)) {
    return response.status(404).end();
  }

  try {
    const { rows: [product] } = await pool.query(
      `SELECT imagem_bytes AS photo FROM PRODUTO
       WHERE id_produto = $1 AND FK_ESTABELECIMENTO_id_empresa = $2
         AND imagem_versao = $3
         AND ($4 OR (ativo = TRUE AND (data_validade IS NULL OR data_validade >= CURRENT_DATE)))`,
      [productId, companyId, version, canPreview],
    );
    if (!product?.photo) return response.status(404).end();
    return response.set('X-Content-Type-Options', 'nosniff').type('image/jpeg').send(product.photo);
  } catch {
    console.error('Product photo retrieval failed');
    return response.status(500).end();
  }
});

// Cadastro de produto.
router.post('/', readProductChanges, async (request, response) => {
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

  const photo = await normalizeProductPhoto(product.imageBase64);
  if (photo === null) return response.status(400).json({ error: 'Escolha uma foto JPG, PNG ou WebP válida de até 2 MB.' });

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
        qtd_estoque, FK_ESTABELECIMENTO_id_empresa, ativo,
        imagem_path, imagem_bytes, imagem_versao
      )
      VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $8, $9)
      RETURNING id_produto`,
      [
        product.name,
        product.description,
        product.category,
        product.price,
        stock,
        companyId,
        product.imagePath ?? null,
        photo ?? null,
        photo ? randomUUID() : null,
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
router.put('/:productId', readProductChanges, async (request, response) => {
  const companyId = getCompanyId(request);
  const productId = getProductId(request);
  const product = validateProduct(request.body);

  if (!companyId || !productId || !product) {
    response.status(400).json({ error: 'Invalid product data' });
    return;
  }
  const photo = await normalizeProductPhoto(product.imageBase64);
  if (photo === null) return response.status(400).json({ error: 'Escolha uma foto JPG, PNG ou WebP válida de até 2 MB.' });

  try {
    const result = await pool.query(
      `UPDATE PRODUTO
          SET nome = $1,
              descricao = $2,
              categoria = $3,
              preco_base = $4,
              imagem_path = CASE WHEN $7 THEN $8 ELSE imagem_path END,
              imagem_bytes = CASE WHEN $7 THEN $9 ELSE imagem_bytes END,
              imagem_versao = CASE WHEN $7 THEN $10 ELSE imagem_versao END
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
        product.imagePath !== undefined || photo !== undefined,
        product.imagePath ?? null,
        photo ?? null,
        photo ? randomUUID() : null,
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
router.patch('/:productId/status', json({ limit: '16kb' }), async (request, response) => {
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
router.patch('/:productId/estoque', json({ limit: '16kb' }), async (request, response) => {
  const companyId = getCompanyId(request);
  const productId = getProductId(request);
  const { quantity, expectedQuantity, expiryDate = null } = request.body ?? {};
  const validStock = value => Number.isInteger(value) && value >= 0 && value <= MAX_INT;
  if (!companyId || !productId || !validStock(quantity) ||
      (expectedQuantity !== undefined && !validStock(expectedQuantity)) ||
      (expiryDate !== null && expiryDate !== '' && !isCalendarDate(expiryDate))) {
    return response.status(400).json({ error: 'Informe quantidade e validade válidas.' });
  }
  if (!canManage(request, response, companyId)) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT COALESCE(qtd_estoque, 0) AS quantity
         FROM PRODUTO
        WHERE id_produto = $1 AND FK_ESTABELECIMENTO_id_empresa = $2
        FOR UPDATE`,
      [productId, companyId],
    );
    if (!current.rowCount) {
      await client.query('ROLLBACK');
      return response.status(404).json({ error: 'Produto não encontrado.' });
    }
    if (expectedQuantity !== undefined && current.rows[0].quantity !== expectedQuantity) {
      await client.query('ROLLBACK');
      return response.status(409).json({ error: 'O estoque mudou enquanto você editava. Confira a quantidade atual e refaça o ajuste.' });
    }

    const updated = await client.query(
      `UPDATE PRODUTO
          SET qtd_estoque = $1, data_validade = $2
        WHERE id_produto = $3 AND FK_ESTABELECIMENTO_id_empresa = $4
        RETURNING qtd_estoque AS quantity, data_validade AS "expiryDate"`,
      [quantity, expiryDate || null, productId, companyId],
    );
    await client.query(
      `INSERT INTO ESTOQUE (quantidade_atual, data_atualizacao, tipo_entrada_saida, FK_PRODUTO_id_produto, observacao)
       VALUES ($1, CURRENT_DATE, 'ajuste', $2, 'Ajuste manual realizado pela loja')`,
      [quantity, productId],
    );
    await client.query('COMMIT');
    return response.json(updated.rows[0]);
  } catch {
    await client.query('ROLLBACK');
    return response.status(500).json({ error: 'Não foi possível atualizar o estoque.' });
  } finally {
    client.release();
  }
});

export default router;
