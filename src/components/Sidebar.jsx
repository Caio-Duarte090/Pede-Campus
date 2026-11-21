function Sidebar(){
    return(
        <aside className="sidebar">

            {/* Colocar a logo entre >|aqui|</span> */}
            <div className="logo">
                <span className="logo-icon"></span> 
                <h2>Pede Campus</h2>
            </div>

            <nav className="menu">
                <a href="#" className="menu-item">
                    <span>▥</span>
                    Meu painel
                </a>

                <a href="#" className="menu-item">
                    <span>⌂</span>
                    Início
                </a>

                <a href="#" className="menu-item active">
                    <span>▤</span>
                    Meus pedidos
                    <span className="notification"></span>
                </a>

                <a href="#" className="menu-item">
                    <span>♙</span>
                    Meus selos
                </a>

                <a href="#" className="menu-item">
                    <span>♙</span>
                    Meu perfil
                </a>
            </nav>

            <div className="company-card">
                <h3>Possui uma empresa?</h3>
                <p>Gerencie produtos, pedidos e estoque</p>

                <a href="#">Área da empresa</a>
                <a href="#">Cadastrar empresa</a>
            </div>

        </aside>
    )
}

export default Sidebar;