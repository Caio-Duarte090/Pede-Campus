
function Sidebar() {
    return (
        <aside className="sidebar">

            <div className="logo">
                <h2>PedeCampus</h2>
            </div>

            <nav className="menu">

                <a href="/painel" className="menu-item">
                    <img src="/icons/painel.svg" alt="" />
                    Meu painel
                </a>

                <a href="/inicio" className="menu-item">
                    <img src="/icons/inicio.svg" alt="" />
                    Início
                </a>

                <a href="/pedidos" className="menu-item active">
                    <img src="/icons/pedidos.svg" alt="" />
                    Meus pedidos
                    <span className="notification"></span>
                </a>

                <a href="/selos" className="menu-item">
                    <img src="/icons/selos.svg" alt="" />
                    Meus selos
                </a>

                <a href="/perfil" className="menu-item">
                    <img src="/icons/perfil.svg" alt="" />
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
