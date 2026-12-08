
function Sidebar() {
    return (
        <aside className="sidebar">

            {/* LOGO OFICIAL */}
            <div className="logo">
                <img
                    src="/logo-pedecampus.png"
                    alt="PedeCampus"
                    className="logo-image"
                />
            </div>

            {/* MENU LATERAL */}
            <nav className="menu">

                <a href="/painel" className="menu-item">
                    <img src="/icons/painel.svg" alt="" />
                    <span className="menu-label">Meu painel</span>
                </a>

                <a href="/inicio" className="menu-item">
                    <img src="/icons/inicio.svg" alt="" />
                    <span className="menu-label">Início</span>
                </a>

                <a href="/pedidos" className="menu-item active">
                    <img src="/icons/pedidos.svg" alt="" />
                    <span className="menu-label">Meus pedidos</span>
                    <span className="notification"></span>
                </a>

                <a href="/selos" className="menu-item">
                    <img src="/icons/selos.svg" alt="" />
                    <span className="menu-label">Meus selos</span>
                </a>

                <a href="/perfil" className="menu-item">
                    <img src="/icons/perfil.svg" alt="" />
                    <span className="menu-label">Meu perfil</span>
                </a>

            </nav>

            {/* ÁREA DA EMPRESA */}
            <div className="company-card">
                <h3>Possui uma empresa?</h3>
                <p>Gerencie produtos, pedidos e estoque</p>

                <a href="#/login-empresa">Área da empresa</a>
                <a href="#/cadastro-empresa">Cadastrar empresa</a>
            </div>

        </aside>
    );
}

export default Sidebar;
