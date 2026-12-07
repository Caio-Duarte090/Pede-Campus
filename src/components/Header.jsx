import React, { useState } from "react";

function Header({
    quantidadeCarrinho = 0,
    campusSelecionado,
    setCampusSelecionado
}) {
    const [menuAberto, setMenuAberto] = useState(false);

    const campi = [
        {
            id: 1,
            nome: "Campus Central",
            endereco: "Rua das Palmeiras, 100"
        },
        {
            id: 2,
            nome: "Campus Norte",
            endereco: "Av. Universitária, 500"
        }
    ];

    function selecionarCampus(campus) {
        setCampusSelecionado(campus);
        setMenuAberto(false);
    }

    return (
        <header className="header">

            <div className="campus-selector">
                <button
                    type="button"
                    className="campus-location"
                    onClick={() => setMenuAberto(!menuAberto)}
                >
                    <span className="location-icon">
                        <img src="/icons/localizacao.svg" alt="" />
                    </span>

                    <div>
                        <small>Você está em</small>
                        <strong>{campusSelecionado.nome}</strong>
                    </div>

                    <span>⌄</span>
                </button>

                {menuAberto && (
                    <div className="campus-dropdown">
                        {campi.map((campus) => (
                            <button
                                type="button"
                                key={campus.id}
                                className={`campus-option ${
                                    campusSelecionado.id === campus.id
                                        ? "selected"
                                        : ""
                                }`}
                                onClick={() => selecionarCampus(campus)}
                            >
                                <strong>{campus.nome}</strong>
                                <small>{campus.endereco}</small>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="header-actions">

                <button
                    className="login-button"
                    onClick={() => window.location.hash = "/login"}
                >
                    <img src="/icons/entrar.svg" alt="" />
                    Entrar
                </button>

                <button
                    className="company-button"
                    onClick={() => window.location.hash = "/login-empresa"}
                >
                    <img src="/icons/empresa.svg" alt="" />
                    Empresa
                </button>

                <button
                    className="notification-button"
                    onClick={() => window.location.href = "/notificacoes"}
                    aria-label="Notificações"
                >
                    <img src="/icons/notificacoes.svg" alt="" />
                </button>

                <button
                    className="cart-button"
                    onClick={() => window.location.href = "/carrinho"}
                    aria-label={`Carrinho com ${quantidadeCarrinho} pedidos`}
                >
                    <img src="/icons/carrinho.svg" alt="" />
                    Carrinho

                    {quantidadeCarrinho > 0 && (
                        <span className="cart-count">
                            {quantidadeCarrinho}
                        </span>
                    )}
                </button>

            </div>
        </header>
    );
}

export default Header;
