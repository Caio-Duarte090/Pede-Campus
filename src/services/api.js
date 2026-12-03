
const API_URL = "/api";

function headersAutenticados(headersAdicionais = {}) {
    const token = sessionStorage.getItem("pedeCampusToken");

    return {
        ...headersAdicionais,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
}

// Consultar um pedido do cliente autenticado.
export async function buscarPedido(id) {
    const resposta = await fetch(`${API_URL}/pedidos/${encodeURIComponent(id)}`, {
        headers: headersAutenticados(),
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
        throw new Error(
            dados.error || dados.mensagem || "Erro ao consultar pedido."
        );
    }

    return dados;
}

// Atualizar o status de um pedido.
export async function atualizarStatusPedido(id, status, dadosAdicionais = {}) {
    const resposta = await fetch(
        `${API_URL}/pedidos/${encodeURIComponent(id)}/status`,
        {
            method: "PATCH",
            headers: headersAutenticados({
                "Content-Type": "application/json",
            }),
            body: JSON.stringify({
                status,
                ...dadosAdicionais,
            }),
        }
    );

    const dados = await resposta.json();

    if (!resposta.ok) {
        throw new Error(
            dados.error || dados.mensagem || "Erro ao atualizar pedido."
        );
    }

    return dados;
}

export async function buscarEstabelecimentos(campusId) {
    const response = await fetch(
        `/api/estabelecimentos?campusId=${campusId}`
    );

    if (!response.ok) {
        throw new Error("Erro ao buscar estabelecimentos.");
    }

    return response.json();
}
