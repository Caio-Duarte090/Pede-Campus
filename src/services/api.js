
const API_URL = "/api";

// Consultar um pedido pelo ID
export async function buscarPedido(id) {
    try {
        const resposta = await fetch(`${API_URL}/pedidos/${id}`);
        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || "Erro ao consultar pedido.");
        }

        return dados;
    } catch (erro) {
        console.error("Erro ao buscar pedido:", erro);
        throw erro;
    }
}

// Atualizar o status de um pedido
export async function atualizarStatusPedido(id, status, dadosAdicionais = {}) {
    try {
        const resposta = await fetch(
            `${API_URL}/pedidos/${id}/status`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    status,
                    ...dadosAdicionais
                })
            }
        );

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || "Erro ao atualizar pedido.");
        }

        return dados;
    } catch (erro) {
        console.error("Erro ao atualizar pedido:", erro);
        throw erro;
    }
}
