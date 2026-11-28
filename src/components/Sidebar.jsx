
function Sidebar() {
    return (
        <aside className="sidebar">

            {/* Logo */}
            <div className="logo">
                <span className="logo-icon"></span>
                <h2>Pede Campus</h2>
            </div>

            <nav className="menu">

                <a href="/painel" className="menu-item">
                    <span>▥</span>
                    Meu painel
                </a>

                <a href="/inicio" className="menu-item">
                    <span>⌂</span>
                    Início
                </a>

                <a href="/pedidos" className="menu-item active">
                    <span>▤</span>
                    Meus pedidos
                    <span className="notification"></span>
                </a>

                <a href="/selos" className="menu-item">
                    <span>♙</span>
                    Meus selos
                </a>

                <a href="/perfil" className="menu-item">
                    <span>♙</span>
                    Meu perfil
                </a>

            </nav>

            <div className="company-card">
                <h3>Possui uma empresa?</h3>
                <p>Gerencie produtos, pedidos e estoque</p>

                <a href="/empresa">Área da empresa</a>
                <a href="/empresa/cadastro">Cadastrar empresa</a>
            </div>

        </aside>
    );
}

export default Sidebar;
