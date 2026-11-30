import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router({ mergeParams: true });
const INVALID_COMPANY_RESPONSE = Object.freeze({ error: 'Invalid request' });
const COMPANY_NOT_FOUND_RESPONSE = Object.freeze({ error: 'Company not found' });
const UNAVAILABLE_RESPONSE = Object.freeze({ error: 'Unable to retrieve products' });
const MAX_POSTGRES_INTEGER = 2147483647;

router.get('/', async (request, response) => {
  const { empresaId } = request.params;

  if (!/^[1-9]\d*$/.test(empresaId)) {
    response.status(400).json(INVALID_COMPANY_RESPONSE);
    return;
  }

  const companyId = Number(empresaId);

  if (!Number.isSafeInteger(companyId) || companyId > MAX_POSTGRES_INTEGER) {
    response.status(400).json(INVALID_COMPANY_RESPONSE);
    return;
  }

  try {
    const result = await pool.query(
      `SELECT
         e.id_empresa AS "companyId",
         e.nome AS "companyName",
         p.id_produto AS "productId",
         p.nome AS name,
         p.descricao AS description,
         p.categoria AS category,
         (p.preco_base * 100)::bigint AS "unitPriceCents",
         GREATEST(COALESCE(p.qtd_estoque, 0), 0) AS "stockQuantity"
       FROM ESTABELECIMENTO e
       LEFT JOIN PRODUTO p
         ON p.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
        AND p.preco_base IS NOT NULL
        AND p.preco_base >= 0
        AND NULLIF(BTRIM(p.nome), '') IS NOT NULL
       WHERE e.id_empresa = $1
       ORDER BY p.id_produto`,
      [companyId],
    );

    if (result.rows.length === 0) {
      response.status(404).json(COMPANY_NOT_FOUND_RESPONSE);
      return;
    }

    const products = result.rows
      .filter((row) => row.productId !== null)
      .map((row) => {
        const unitPriceCents = Number(row.unitPriceCents);

        if (!Number.isSafeInteger(unitPriceCents)) {
          throw new Error('Product price is outside the supported range');
        }

        return {
          productId: row.productId,
          name: row.name,
          description: row.description ?? '',
          category: row.category?.trim() || 'Outros',
          unitPriceCents,
          stockQuantity: row.stockQuantity,
          companyId: row.companyId,
          companyName: row.companyName ?? '',
        };
      });

    response.status(200).json(products);
  } catch {
    console.error('Product catalog request failed');
    response.status(500).json(UNAVAILABLE_RESPONSE);
  }
});

export default router;
