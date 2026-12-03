
function PickupCode({ pedido }) {
    const statusPreparo = pedido.preparationStatus || pedido.status;

    const cancelado =
        pedido.status === "cancelado" || statusPreparo === "cancelado";

    const pronto = statusPreparo === "pronto";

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
                {cancelado ? "--" : pedido.pickupCode || "Não disponível"}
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
                            {pedido.pickupLocation || "Não informado"}
                        </strong>
                    </div>
                </div>

                <div className="information-item">
                    <span>▤</span>
                    <div>
                        <small>Pedido</small>

                        {pedido.items && pedido.items.length > 0 ? (
                            pedido.items.map((produto) => (
                                <strong key={produto.productId}>
                                    {produto.quantity}x {produto.name}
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
