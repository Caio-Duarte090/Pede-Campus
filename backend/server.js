
const express = require("express");
const cors = require("cors");
const pool = require("./db");
require("dotenv").config();

const app = express();

// Configurações do servidor
app.use(cors());
app.use(express.json());

// Rota inicial para testar o servidor
app.get("/", (req, res) => {
    res.send("API do PedeCampus está funcionando!");
});


// Consultar estabelecimentos por campus
app.get("/api/estabelecimentos", async (req, res) => {
    const campusId = Number(req.query.campusId);

    console.log("Campus recebido pela API:", campusId);

    if (!Number.isInteger(campusId) || campusId <= 0) {
        return res.status(400).json({
            mensagem: "ID do campus inválido."
        });
    }

    try {
        const resultado = await pool.query(
            `SELECT
                id_empresa,
                nome,
                fk_campus_id_campus
             FROM ESTABELECIMENTO
             WHERE fk_campus_id_campus = $1
             ORDER BY nome`,
            [campusId]
        );

        res.json(resultado.rows);

    } catch (erro) {
        console.error("Erro ao consultar estabelecimentos:", erro);

        res.status(500).json({
            mensagem: "Erro ao consultar estabelecimentos."
        });
    }
});

// Consultar pedido
app.get("/api/pedidos/:id", async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            mensagem: "ID do pedido inválido."
        });
    }

    try {
        const resultado = await pool.query(
            `SELECT
                id_pedido,
                valor_total,
                codigo_retirada,
                data_hora_pedido,
                status,
                status_preparo,
                nome_estabelecimento_snapshot,
                local_retirada_snapshot
             FROM PEDIDO
             WHERE id_pedido = $1`,
            [id]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Pedido não encontrado."
            });
        }

        const pedido = resultado.rows[0];

        // Gerar número de exibição do pedido
        const numeroPedido = `PC-${String(pedido.id_pedido).padStart(4, "0")}`;

        // Buscar os produtos do pedido
        const produtos = await pool.query(
            `SELECT
                IP.id_item_pedido,
                COALESCE(IP.nome_produto_snapshot, P.nome) AS nome,
                IP.quantidade,
                IP.preco_unitario
             FROM ITEM_PEDIDO IP
             INNER JOIN PRODUTO P
                ON IP.FK_PRODUTO_id_produto = P.id_produto
             WHERE IP.FK_PEDIDO_id_pedido = $1`,
            [id]
        );

        res.json({
            id: pedido.id_pedido,
            numeroPedido: numeroPedido,
            valorTotal: pedido.valor_total,
            status: pedido.status_preparo,
            statusPedido: pedido.status,
            codigoRetirada: pedido.codigo_retirada,
            dataHoraPedido: pedido.data_hora_pedido,
            estabelecimento: pedido.nome_estabelecimento_snapshot,
            localRetirada: pedido.local_retirada_snapshot,
            produtos: produtos.rows
        });

    } catch (erro) {
        console.error("Erro ao consultar pedido:", erro);

        res.status(500).json({
            mensagem: "Erro ao consultar pedido."
        });
    }
});

// Atualizar status do pedido
app.patch("/api/pedidos/:id/status", async (req, res) => {
    const id = Number(req.params.id);
    const novoStatus = req.body.status;

    const statusPermitidos = [
        "recebido",
        "em_preparo",
        "pronto",
        "cancelado"
    ];

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            mensagem: "ID do pedido inválido."
        });
    }

    if (!statusPermitidos.includes(novoStatus)) {
        return res.status(400).json({
            mensagem: "Status inválido."
        });
    }

    const atorTipo = req.body.ator_tipo || "empresa";
    const atorId = req.body.ator_id ?? null;

    if (!["cliente", "empresa", "sistema"].includes(atorTipo)) {
        return res.status(400).json({
            mensagem: "Tipo de responsável inválido."
        });
    }

    if (atorId !== null && (!Number.isInteger(Number(atorId)) || Number(atorId) <= 0)) {
        return res.status(400).json({
            mensagem: "ID do responsável inválido."
        });
    }

    const conexao = await pool.connect();

    try {
        await conexao.query("BEGIN");

        // Verificar se o pedido existe
        const resultado = await conexao.query(
            `SELECT id_pedido, status_preparo,
                    FK_ESTABELECIMENTO_id_empresa
             FROM PEDIDO
             WHERE id_pedido = $1
             FOR UPDATE`,
            [id]
        );

        if (resultado.rows.length === 0) {
            await conexao.query("ROLLBACK");

            return res.status(404).json({
                mensagem: "Pedido não encontrado."
            });
        }

        const pedido = resultado.rows[0];

        // Verificar se o status realmente mudou
        if (pedido.status_preparo === novoStatus) {
            await conexao.query("COMMIT");

            return res.json({
                mensagem: "O pedido já possui esse status.",
                status: novoStatus
            });
        }

        // Atualizar status do pedido
        await conexao.query(
            `UPDATE PEDIDO
             SET status_preparo = $1
             WHERE id_pedido = $2`,
            [novoStatus, id]
        );

        // Registrar alteração no histórico
        await conexao.query(
            `INSERT INTO PEDIDO_STATUS_HISTORICO
                (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, ator_id)
             VALUES ($1, $2, $3, $4)`,
            [id, novoStatus, atorTipo, atorId]
        );

        // Criar notificação para a empresa
        const mensagens = {
            recebido: "O pedido foi marcado como recebido.",
            em_preparo: "O pedido está em preparo.",
            pronto: "O pedido está pronto para retirada.",
            cancelado: "O pedido foi cancelado."
        };

        await conexao.query(
            `INSERT INTO NOTIFICACAO_EMPRESA
                (FK_ESTABELECIMENTO_id_empresa,
                 FK_PEDIDO_id_pedido,
                 tipo,
                 mensagem)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (FK_PEDIDO_id_pedido, tipo) DO NOTHING`,
            [
                pedido.fk_estabelecimento_id_empresa,
                id,
                `status_${novoStatus}`,
                mensagens[novoStatus]
            ]
        );

        await conexao.query("COMMIT");

        res.json({
            mensagem: "Status atualizado com sucesso!",
            pedido: {
                id: id,
                statusAnterior: pedido.status_preparo,
                novoStatus: novoStatus
            }
        });

    } catch (erro) {
        await conexao.query("ROLLBACK");

        console.error("Erro ao atualizar pedido:", erro);

        res.status(500).json({
            mensagem: "Erro ao atualizar status do pedido."
        });

    } finally {
        conexao.release();
    }
});

// Inicialização do servidor
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});
