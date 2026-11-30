const express = require('express');
const router = express.Router();
const pool = require('../db');

// 1. Listar pedidos da empresa (com filtro opcional por status)
router.get('/empresa/:id_empresa/pedidos', async (req, res) => {
  const { id_empresa } = req.params;
  const { status } = req.query; 

  try {
    let query = `
      SELECT 
        p.id_pedido, 
        p.status, 
        p.data_hora_pedido, 
        c.nome AS nome_cliente,
        STRING_AGG(pr.nome || ' (x' || ip.quantidade || ')', ', ') AS itens
      FROM pedido p
      JOIN cliente c ON p.fk_cliente_id_cliente = c.id_cliente
      JOIN item_pedido ip ON p.id_pedido = ip.fk_pedido_id_pedido
      JOIN produto pr ON ip.fk_produto_id_produto = pr.id_produto
      WHERE p.fk_estabelecimento_id_empresa = $1
    `;
    const values = [id_empresa];

    if (status) {
      query += ` AND p.status = $2`;
      values.push(status);
    }

    query += ` GROUP BY p.id_pedido, p.status, p.data_hora_pedido, c.nome ORDER BY p.data_hora_pedido DESC`;

    const result = await pool.query(query, values);
    res.json(result.rows);
  } catch (err) {
    console.error("ERRO NA ROTA 1:", err.message);
    res.status(500).json({ error: 'Erro ao buscar pedidos da empresa.', detalhe: err.message });
  }
});

// 2. Aceitar ou Recusar pedido (Muda o status)
router.patch('/pedidos/:id_pedido/status', async (req, res) => {
  const { id_pedido } = req.params;
  const { novo_status } = req.body; // Ex: 'em_preparo' ou 'cancelado'

  try {
    const result = await pool.query(
      'UPDATE pedido SET status = $1 WHERE id_pedido = $2 RETURNING *',
      [novo_status, id_pedido]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    res.json({ message: 'Status atualizado com sucesso!', pedido: result.rows[0] });
  } catch (err) {
    console.error("ERRO NA ROTA 2:", err.message);
    res.status(500).json({ error: 'Erro ao atualizar status.', detalhe: err.message });
  }
});

// 3. Avançar status (De 'em_preparo' para 'concluido')
router.put('/pedidos/:id_pedido/avancar', async (req, res) => {
  const { id_pedido } = req.params;

  try {
    // Atualiza para 'concluido' apenas se estiver 'em_preparo'
    const result = await pool.query(
      "UPDATE pedido SET status = 'concluido' WHERE id_pedido = $1 AND status = 'em_preparo' RETURNING *",
      [id_pedido]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({ error: 'Pedido não está em preparo ou não foi encontrado.' });
    }
    res.json({ message: 'Pedido pronto para retirada!', pedido: result.rows[0] });
  } catch (err) {
    console.error("ERRO NA ROTA 3:", err.message);
    res.status(500).json({ error: 'Erro ao avançar status.', detalhe: err.message });
  }
});

// 4. Acompanhar pedido do cliente (Visão do cliente)
router.get('/cliente/:id_cliente/pedidos/:id_pedido', async (req, res) => {
  const { id_cliente, id_pedido } = req.params;

  try {
    const query = `
      SELECT 
        p.id_pedido, 
        p.status, 
        p.codigo_retirada, 
        p.data_hora_pedido,
        e.nome AS nome_estabelecimento,
        e.localizacao_campus
      FROM pedido p
      JOIN estabelecimento e ON p.fk_estabelecimento_id_empresa = e.id_empresa
      WHERE p.id_pedido = $1 AND p.fk_cliente_id_cliente = $2
    `;
    
    const result = await pool.query(query, [id_pedido, id_cliente]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Pedido não encontrado para este cliente.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error("ERRO NA ROTA 4:", err.message);
    res.status(500).json({ error: 'Erro ao buscar acompanhamento do pedido.', detalhe: err.message });
  }
});

module.exports = router;