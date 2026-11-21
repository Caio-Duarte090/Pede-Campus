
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

                <button className="login-button">
                    ♙ Entrar
                </button>

                <button className="company-button">
                    ▣ Empresa
                </button>

                <button className="notification-button">
                    ♧
                </button>

                <button className="cart-button">
                    🛒 Carrinho
                    <span className="cart-count">1</span>
                </button>

            </div>

        </header>
    );
}

export default Header;
