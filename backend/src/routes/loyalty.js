
import express from 'express';
import { pool } from '../db/pool.js';

const router = express.Router();

function customerId(request) {
  const id = request.auth?.customerId;
  return Number.isInteger(id) && id > 0 ? id : null;
}

function companyId(request) {
  const id = request.auth?.companyId;
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
}

function requireCustomer(request, response) {
  const id = customerId(request);
  if (!id) {
    response.status(401).json({ error: 'Acesso permitido somente a clientes.' });
    return null;
  }
  return id;
}

function requireCompany(request, response) {
  const id = companyId(request);
  if (!id) {
    response.status(401).json({ error: 'Acesso permitido somente à empresa.' });
    return null;
  }
  return id;
}

// CLIENTE: saldo e recompensas de cada estabelecimento
router.get('/cliente', async (request, response) => {
  const id = requireCustomer(request, response);
  if (!id) return;

  try {
    const result = await pool.query(
      `SELECT
          e.id_empresa AS "companyId",
          e.nome AS "companyName",
          COALESCE(s.total_selos, 0)::int AS "balance",
          COALESCE(
            json_agg(
              json_build_object(
                'id', r.id_recompensa,
                'name', r.nome,
                'description', r.descricao,
                'sealCost', r.custo_selos,
                'availableQuantity', r.quantidade_disponivel
              )
              ORDER BY r.custo_selos
            ) FILTER (WHERE r.id_recompensa IS NOT NULL),
            '[]'::json
          ) AS rewards
       FROM FIDELIDADE_PROGRAMA fp
       JOIN ESTABELECIMENTO e
         ON e.id_empresa = fp.FK_ESTABELECIMENTO_id_empresa
       LEFT JOIN (
         SELECT
           x.FK_ESTABELECIMENTO_id_empresa AS company_id,
           COUNT(*)::int - COALESCE((
             SELECT SUM(res.selos_gastos)
             FROM FIDELIDADE_RESGATE res
             WHERE res.FK_CLIENTE_id_cliente = x.FK_CLIENTE_id_cliente
               AND res.FK_ESTABELECIMENTO_id_empresa = x.FK_ESTABELECIMENTO_id_empresa
               AND res.status <> 'cancelado'
           ), 0)::int AS total_selos
         FROM FIDELIDADE_SELO x
         WHERE x.FK_CLIENTE_id_cliente = $1
         GROUP BY x.FK_CLIENTE_id_cliente, x.FK_ESTABELECIMENTO_id_empresa
       ) s ON s.company_id = e.id_empresa
       LEFT JOIN FIDELIDADE_RECOMPENSA r
         ON r.FK_ESTABELECIMENTO_id_empresa = e.id_empresa
        AND r.ativo = TRUE
       WHERE fp.ativo = TRUE
       GROUP BY e.id_empresa, e.nome, s.total_selos
       ORDER BY e.nome`,
      [id],
    );

    response.json(result.rows);
  } catch (error) {
    console.error('Erro ao consultar fidelidade:', error);
    response.status(500).json({ error: 'Não foi possível consultar os selos.' });
  }
});

// CLIENTE: resgatar recompensa
router.post('/resgates', async (request, response) => {
  const id = requireCustomer(request, response);
  if (!id) return;

  const rewardId = validId(String(request.body?.rewardId ?? ''));
  if (!rewardId) {
    response.status(400).json({ error: 'Recompensa inválida.' });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const rewardResult = await client.query(
      `SELECT
          r.id_recompensa,
          r.FK_ESTABELECIMENTO_id_empresa AS company_id,
          r.nome,
          r.custo_selos,
          r.quantidade_disponivel
       FROM FIDELIDADE_RECOMPENSA r
       JOIN FIDELIDADE_PROGRAMA fp
         ON fp.FK_ESTABELECIMENTO_id_empresa = r.FK_ESTABELECIMENTO_id_empresa
        AND fp.ativo = TRUE
       WHERE r.id_recompensa = $1
         AND r.ativo = TRUE
       FOR UPDATE OF r`,
      [rewardId],
    );

    if (!rewardResult.rowCount) {
      await client.query('ROLLBACK');
      response.status(404).json({ error: 'Recompensa indisponível.' });
      return;
    }

    const reward = rewardResult.rows[0];

    if (reward.quantidade_disponivel !== null &&
        reward.quantidade_disponivel <= 0) {
      await client.query('ROLLBACK');
      response.status(409).json({ error: 'Essa recompensa está esgotada.' });
      return;
    }

    const balanceResult = await client.query(
      `SELECT
          (SELECT COUNT(*) FROM FIDELIDADE_SELO
            WHERE FK_CLIENTE_id_cliente = $1
              AND FK_ESTABELECIMENTO_id_empresa = $2)
          -
          COALESCE((SELECT SUM(selos_gastos) FROM FIDELIDADE_RESGATE
            WHERE FK_CLIENTE_id_cliente = $1
              AND FK_ESTABELECIMENTO_id_empresa = $2
              AND status <> 'cancelado'), 0) AS saldo`,
      [id, reward.company_id],
    );

    const balance = Number(balanceResult.rows[0].saldo);

    if (balance < reward.custo_selos) {
      await client.query('ROLLBACK');
      response.status(409).json({
        error: 'Você ainda não tem selos suficientes.',
        balance,
        required: reward.custo_selos,
      });
      return;
    }

    if (reward.quantidade_disponivel !== null) {
      await client.query(
        `UPDATE FIDELIDADE_RECOMPENSA
         SET quantidade_disponivel = quantidade_disponivel - 1
         WHERE id_recompensa = $1`,
        [rewardId],
      );
    }

    const redemption = await client.query(
      `INSERT INTO FIDELIDADE_RESGATE (
         FK_CLIENTE_id_cliente,
         FK_ESTABELECIMENTO_id_empresa,
         FK_RECOMPENSA_id_recompensa,
         selos_gastos,
         status
       )
       VALUES ($1, $2, $3, $4, 'solicitado')
       RETURNING id_resgate AS "redemptionId", status`,
      [id, reward.company_id, rewardId, reward.custo_selos],
    );

    await client.query('COMMIT');

    response.status(201).json({
      message: 'Recompensa resgatada com sucesso!',
      ...redemption.rows[0],
      balance: balance - reward.custo_selos,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Erro ao resgatar recompensa:', error);
    response.status(500).json({ error: 'Não foi possível resgatar a recompensa.' });
  } finally {
    client.release();
  }
});

// EMPRESA: consultar programa e recompensas
router.get('/empresa', async (request, response) => {
  const id = requireCompany(request, response);
  if (!id) return;

  try {
    const program = await pool.query(
      `SELECT ativo FROM FIDELIDADE_PROGRAMA
       WHERE FK_ESTABELECIMENTO_id_empresa = $1`,
      [id],
    );

    const rewards = await pool.query(
      `SELECT
          id_recompensa AS id,
          nome AS name,
          descricao AS description,
          custo_selos AS "sealCost",
          quantidade_disponivel AS "availableQuantity",
          ativo AS active
       FROM FIDELIDADE_RECOMPENSA
       WHERE FK_ESTABELECIMENTO_id_empresa = $1
       ORDER BY id_recompensa DESC`,
      [id],
    );

    response.json({
      active: program.rows[0]?.ativo ?? false,
      rewards: rewards.rows,
    });
  } catch (error) {
    console.error('Erro ao consultar programa:', error);
    response.status(500).json({ error: 'Não foi possível consultar o programa.' });
  }
});

// EMPRESA: ativar ou desativar programa
router.put('/empresa', async (request, response) => {
  const id = requireCompany(request, response);
  if (!id) return;

  if (typeof request.body?.active !== 'boolean') {
    response.status(400).json({ error: 'Informe se o programa ficará ativo.' });
    return;
  }

  try {
    await pool.query(
      `INSERT INTO FIDELIDADE_PROGRAMA
        (FK_ESTABELECIMENTO_id_empresa, ativo)
       VALUES ($1, $2)
       ON CONFLICT (FK_ESTABELECIMENTO_id_empresa)
       DO UPDATE SET ativo = EXCLUDED.ativo`,
      [id, request.body.active],
    );

    response.json({ message: 'Programa atualizado.', active: request.body.active });
  } catch (error) {
    console.error('Erro ao atualizar programa:', error);
    response.status(500).json({ error: 'Não foi possível atualizar o programa.' });
  }
});

// EMPRESA: cadastrar recompensa
router.post('/empresa/recompensas', async (request, response) => {
  const id = requireCompany(request, response);
  if (!id) return;

  const { name, description, sealCost, availableQuantity } = request.body ?? {};
  const cost = Number(sealCost);
  const quantity = availableQuantity === '' || availableQuantity === null ||
    availableQuantity === undefined ? null : Number(availableQuantity);

  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
      !Number.isInteger(cost) || cost <= 0 ||
      (quantity !== null && (!Number.isInteger(quantity) || quantity < 0))) {
    response.status(400).json({ error: 'Confira os dados da recompensa.' });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO FIDELIDADE_RECOMPENSA (
         FK_ESTABELECIMENTO_id_empresa, nome, descricao,
         custo_selos, quantidade_disponivel
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id_recompensa AS id`,
      [id, name.trim(), description?.trim() || null, cost, quantity],
    );

    response.status(201).json({
      message: 'Recompensa cadastrada.',
      id: result.rows[0].id,
    });
  } catch (error) {
    console.error('Erro ao cadastrar recompensa:', error);
    response.status(500).json({ error: 'Não foi possível cadastrar a recompensa.' });
  }
});

// EMPRESA: editar ou desativar recompensa
router.patch('/empresa/recompensas/:id', async (request, response) => {
  const id = requireCompany(request, response);
  if (!id) return;

  const rewardId = validId(request.params.id);
  if (!rewardId) {
    response.status(400).json({ error: 'Recompensa inválida.' });
    return;
  }

  const { name, description, sealCost, availableQuantity, active } = request.body ?? {};
  const cost = sealCost === undefined ? null : Number(sealCost);
  const quantity = availableQuantity === undefined ? null :
    (availableQuantity === '' ? null : Number(availableQuantity));

  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
    response.status(400).json({ error: 'Nome inválido.' });
    return;
  }
  if (cost !== null && (!Number.isInteger(cost) || cost <= 0)) {
    response.status(400).json({ error: 'Custo em selos inválido.' });
    return;
  }
  if (quantity !== null && (!Number.isInteger(quantity) || quantity < 0)) {
    response.status(400).json({ error: 'Quantidade inválida.' });
    return;
  }
  if (active !== undefined && typeof active !== 'boolean') {
    response.status(400).json({ error: 'Situação inválida.' });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE FIDELIDADE_RECOMPENSA
       SET nome = COALESCE($1, nome),
           descricao = CASE WHEN $2 THEN $3 ELSE descricao END,
           custo_selos = COALESCE($4, custo_selos),
           quantidade_disponivel = CASE WHEN $5 THEN $6 ELSE quantidade_disponivel END,
           ativo = COALESCE($7, ativo)
       WHERE id_recompensa = $8
         AND FK_ESTABELECIMENTO_id_empresa = $9
       RETURNING id_recompensa`,
      [
        name === undefined ? null : name.trim(),
        description !== undefined,
        description?.trim() || null,
        cost,
        availableQuantity !== undefined,
        quantity,
        active ?? null,
        rewardId,
        id,
      ],
    );

    if (!result.rowCount) {
      response.status(404).json({ error: 'Recompensa não encontrada.' });
      return;
    }

    response.json({ message: 'Recompensa atualizada.' });
  } catch (error) {
    console.error('Erro ao atualizar recompensa:', error);
    response.status(500).json({ error: 'Não foi possível atualizar a recompensa.' });
  }
});

export default router;