
import { useEffect, useState } from "react";

function Header({
    quantidadeCarrinho = 0,
    campusSelecionado,
    setCampusSelecionado
}) {
    const [menuAberto, setMenuAberto] = useState(false);

    const [clienteLogado, setClienteLogado] = useState(() => {
        return (
            sessionStorage.getItem("pedeCampusTipo") === "cliente" &&
            Boolean(sessionStorage.getItem("pedeCampusToken"))
        );
    });

    useEffect(() => {
        function verificarLogin() {
            const tipo = sessionStorage.getItem("pedeCampusTipo");
            const token = sessionStorage.getItem("pedeCampusToken");

            setClienteLogado(
                tipo === "cliente" && Boolean(token)
            );
        }

        window.addEventListener("hashchange", verificarLogin);
        window.addEventListener("storage", verificarLogin);

        return () => {
            window.removeEventListener("hashchange", verificarLogin);
            window.removeEventListener("storage", verificarLogin);
        };
    }, []);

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

    function navegar(rota) {
        window.location.hash = rota;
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

                    <span className="campus-arrow">⌄</span>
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

            <div className="top-actions">

                <label className="search-box">
                    <span aria-hidden="true">⌕</span>
                    <input
                        type="search"
                        placeholder="Buscar no cardápio"
                        aria-label="Buscar no cardápio"
                    />
                </label>

                <button
                    type="button"
                    className="login-action"
                    onClick={() => navegar(clienteLogado ? "/perfil" : "/login")}
                >
                    <span aria-hidden="true">♙</span>
                    <span>{clienteLogado ? "Minha conta" : "Entrar"}</span>
                </button>

                <button
                    type="button"
                    className="mode-switch"
                    onClick={() => navegar("/login-empresa")}
                >
                    <img src="/icons/empresa.svg" alt="" />
                    <span>Empresa</span>
                </button>

                <button
                    type="button"
                    className="icon-button"
                    onClick={() => navegar("/notificacoes")}
                    aria-label="Notificações"
                >
                    <img src="/icons/notificacoes.svg" alt="" />
                    <i />
                </button>

                <button
                    type="button"
                    className="cart-button"
                    onClick={() => navegar("/carrinho")}
                    aria-label={`Carrinho com ${quantidadeCarrinho} itens`}
                >
                    <img src="/icons/carrinho.svg" alt="" />
                    <span>Carrinho</span>
                    <b>{quantidadeCarrinho}</b>
                </button>

            </div>
        </header>
    );
}

export default Header;
