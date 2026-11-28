
function Header() {
    return (
        <header className="header">

            <div className="campus-location">
                <span className="location-icon">⌖</span>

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
                    ♙ Entrar
                </button>

                <button
                    className="company-button"
                    onClick={() => window.location.href = "/empresa"}
                >
                    ▣ Empresa
                </button>

                <button
                    className="notification-button"
                    onClick={() => window.location.href = "/notificacoes"}
                >
                    ♧
                </button>

                <button
                    className="cart-button"
                    onClick={() => window.location.href = "/carrinho"}
                >
                    🛒 Carrinho
                    <span className="cart-count">1</span>
                </button>

            </div>

        </header>
    );
}

export default Header;
