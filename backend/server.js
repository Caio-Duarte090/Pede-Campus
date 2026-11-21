const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

//Configurações do servidor
app.use(cors());
app.use(express.json());

const pedido = {
    id: 1,
    status: "em_preparo",
    previsao: "15 minutos",
    codigoRetirada: "A_18",
    localRetirada: "Sabor do Campus - Bloco A",
    produtos: [
        {
            nome: "Combo universitário",
            quantidade: 1
        }
    ]
};

//Rota inicial para testar o servidor
app.get("/", (req, res) => {
    res.send("API do PedeCampus está funcionando!");
});

//Consultar pedido
app.get("/api/pedidos/:id", (req,res) => {
    const id = Number(req.params.id);

    if(id !== pedido.id){
        return res.status(404).json({
            mensagem: 'Pedido não encontrado.'
        });
    }

    res.json(pedido);
});

//Atualizar status do pedido
app.patch("/api/pedidos/:id/status", (req, res) => {
    const id = Number(req.params.id);
    const novoStatus = req.body.status;

    if(id !== pedido.id){
        return res.status(404).json({
            mensagem: "Pedido não encontrado."
        });
    }

    const statusPermitidos = [
        "pedido_confirmado",
        "em_preparo",
        "pronto_para_retirada",
        "retirado"
    ]

    if(!statusPermitidos.includes(novoStatus)){
        return res.status(400).json({
            mensagem: "Status inválido."
        })
    }

    pedido.status = novoStatus;

    res.json({
        mensagem: "Status atualizado com sucesso!",
        pedido: pedido
    });
});

//Inicialização do servidor
const PORT = process.env.PORT || 3000;

//Escolhendo a porta
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});