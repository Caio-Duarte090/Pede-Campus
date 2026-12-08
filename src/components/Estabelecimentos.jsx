
function Estabelecimentos({ estabelecimentos, carregando, erro }) {
    if (carregando) {
        return <p>Carregando estabelecimentos...</p>;
    }

    if (erro) {
        return <p>{erro}</p>;
    }

    if (estabelecimentos.length === 0) {
        return <p>Nenhum estabelecimento disponível neste campus.</p>;
    }

    return (
        <section className="estabelecimentos-section">
            <h2>Estabelecimentos disponíveis</h2>

            <div className="estabelecimentos-lista">
                {estabelecimentos.map((estabelecimento) => (
                    <article
                        className="estabelecimento-card"
                        key={estabelecimento.id_empresa}
                    >
                        <h3>{estabelecimento.nome}</h3>
                        <p>Disponível neste campus</p>
                    </article>
                ))}
            </div>
        </section>
    );
}

export default Estabelecimentos;
