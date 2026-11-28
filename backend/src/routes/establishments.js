import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const categories = ['Combos', 'Refeições', 'Lanches', 'Bebidas'];
const invalidRequest = { error: 'Invalid request' };
const unavailable = { error: 'Unable to retrieve establishments' };

function normalized(column) {
  return `regexp_replace(normalize(lower(coalesce(${column}, '')), NFD), '[\u0300-\u036f]', '', 'g')`;
}

const catalogQuery = `
  WITH products AS (
    SELECT p.FK_ESTABELECIMENTO_id_empresa AS company_id,
           ${normalized('p.nome')} AS search_name,
           CASE trim(${normalized('p.categoria')})
             WHEN 'combo' THEN 'Combos' WHEN 'combos' THEN 'Combos'
             WHEN 'refeicao' THEN 'Refeições' WHEN 'refeicoes' THEN 'Refeições'
             WHEN 'lanche' THEN 'Lanches' WHEN 'lanches' THEN 'Lanches'
             WHEN 'bebida' THEN 'Bebidas' WHEN 'bebidas' THEN 'Bebidas'
           END AS category
    FROM PRODUTO p
    WHERE p.preco_base >= 0 AND nullif(trim(p.nome), '') IS NOT NULL
  )
  SELECT e.id_empresa AS "companyId",
         COALESCE(e.nome, '') AS "companyName",
         COALESCE(e.localizacao_campus, '') AS location,
         COALESCE(c.nome, '') AS "campusName",
         COALESCE(e.horario_funcionamento, '') AS "openingHours",
         COALESCE(array_agg(DISTINCT p.category) FILTER (WHERE p.category IS NOT NULL), '{}') AS categories
  FROM ESTABELECIMENTO e
  LEFT JOIN CAMPUS c ON c.id_campus = e.FK_CAMPUS_id_campus
  LEFT JOIN products p ON p.company_id = e.id_empresa
`;

router.get('/', async (request, response) => {
  const { q = '', category = '' } = request.query;
  if (typeof q !== 'string' || q.length > 200 || q.includes('\0') ||
      typeof category !== 'string' || (category && category !== 'Todos' && !categories.includes(category))) {
    response.status(400).json(invalidRequest);
    return;
  }

  try {
    const { rows } = await pool.query(`${catalogQuery}
      GROUP BY e.id_empresa, c.nome
      HAVING ($1 = '' OR strpos(${normalized('e.nome')}, $1) > 0
                     OR bool_or(strpos(p.search_name, $1) > 0))
         AND ($2 = '' OR bool_or(p.category = $2))
      ORDER BY e.id_empresa
    `, [q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim(),
         category === 'Todos' ? '' : category]);
    response.json(rows);
  } catch {
    console.error('Establishment listing request failed');
    response.status(500).json(unavailable);
  }
});

router.get('/:empresaId', async (request, response) => {
  const { empresaId } = request.params;
  const id = Number(empresaId);
  if (!/^[1-9]\d*$/.test(empresaId) || id > 2147483647) {
    response.status(400).json(invalidRequest);
    return;
  }

  try {
    const { rows } = await pool.query(`${catalogQuery}
      WHERE e.id_empresa = $1
      GROUP BY e.id_empresa, c.nome
    `, [id]);
    if (!rows.length) {
      response.status(404).json({ error: 'Company not found' });
      return;
    }
    response.json(rows[0]);
  } catch {
    console.error('Establishment details request failed');
    response.status(500).json(unavailable);
  }
});

export default router;
