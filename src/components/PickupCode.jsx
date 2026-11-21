
function PickupCode({ pedido }) {
    return (
        <aside className="pickup-card">

            <div className="pickup-header">
                <small>CÓDIGO DE RETIRADA</small>
            </div>

            <div className="pickup-number">
                {pedido.codigoRetirada}
            </div>

            <p className="pickup-instruction">
                {pedido.status === "retirado"
                    ? "Pedido retirado com sucesso! Bom apetite!"
                    : pedido.status === "pronto_para_retirada"
                    ? "Seu pedido está pronto! Apresente o código no balcão."
                    : "Aguarde seu pedido ficar pronto para realizar a retirada."}
            </p>

            <div className="pickup-information">

                <div className="information-item">
                    <span>⌖</span>

                    <div>
                        <small>Local de retirada</small>
                        <strong>{pedido.localRetirada}</strong>
                    </div>
                </div>

                <div className="information-item">
                    <span>▤</span>

                    <div>
                        <small>Pedido</small>

                        {pedido.produtos.map((produto, index) => (
                            <strong key={index}>
                                {produto.quantidade}x {produto.nome}
                            </strong>
                        ))}
                    </div>
                </div>

            </div>

            <button className="back-button">
                Voltar ao início
            </button>

        </aside>
    );
}

export default PickupCode;
