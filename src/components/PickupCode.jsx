
function PickupCode({ pedido }) {
    const cancelado = pedido.status === "cancelado";
    const pronto = pedido.status === "pronto";

    let mensagem = "";

    if (cancelado) {
        mensagem = "Este pedido foi cancelado.";
    } else if (pronto) {
        mensagem = "Seu pedido está pronto! Apresente o código no balcão.";
    } else {
        mensagem = "Aguarde seu pedido ficar pronto para realizar a retirada.";
    }

    return (
        <aside className="pickup-card">

            <div className="pickup-header">
                <small>CÓDIGO DE RETIRADA</small>
            </div>

            <div className="pickup-number">
                {cancelado ? "--" : pedido.codigoRetirada || "Não disponível"}
            </div>

            <p className="pickup-instruction">
                {mensagem}
            </p>

            <div className="pickup-information">

                <div className="information-item">
                    <span>⌖</span>
                    <div>
                        <small>Local de retirada</small>
                        <strong>
                            {pedido.localRetirada || "Não informado"}
                        </strong>
                    </div>
                </div>

                <div className="information-item">
                    <span>▤</span>
                    <div>
                        <small>Pedido</small>

                        {pedido.produtos && pedido.produtos.length > 0 ? (
                            pedido.produtos.map((produto, index) => (
                                <strong key={index}>
                                    {produto.quantidade}x {produto.nome}
                                </strong>
                            ))
                        ) : (
                            <strong>Nenhum produto encontrado.</strong>
                        )}
                    </div>
                </div>

            </div>

            <button
                className="back-button"
                onClick={() => window.location.href = "/"}
            >
                Voltar ao início
            </button>

        </aside>
    );
}

export default PickupCode;
