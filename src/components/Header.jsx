
function Header() {
    return (
        <header className="header">

            <div className="campus-location">
                <span className="location-icon">
                    <img src="/icons/localizacao.svg" alt="" />
                </span>

                <div>
                    <small>Você está em</small>
                    <strong>Campus Central · Bloco A</strong>
                </div>

                <span>⌄</span>
            </div>

            <div className="header-actions">

                <button
                    className="login-button"
                    onClick={() => window.location.href = "/login"}
                >
                    <img src="/icons/entrar.svg" alt="" />
                    Entrar
                </button>

                <button
                    className="company-button"
                    onClick={() => window.location.href = "/empresa"}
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
                >
                    <img src="/icons/carrinho.svg" alt="" />
                    Carrinho
                    <span className="cart-count">1</span>
                </button>

            </div>

        </header>
    );
}

export default Header;
