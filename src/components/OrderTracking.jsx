import { useEffect, useState, useRef } from "react";
import PickupCode from "./PickupCode";

function OrderTracking() {
    const [pedido, setPedido] = useState(null);
    const [erro, setErro] = useState("");
    const [aviso, setAviso] = useState("");
    const statusAnterior = useRef("");

    
    useEffect(() => {

        async function carregarPedido() {
            try {
                const response = await fetch(
                    "http://localhost:3000/api/pedidos/1"
                );

                if (!response.ok) {
                    throw new Error("Erro ao buscar pedido.");
                }

                const dados = await response.json();

                //Verifica se o pedido acabou de ficar pronto
                if(
                    statusAnterior.current !== "" &&
                    statusAnterior.current !== "pronto_para_retirada" &&
                    dados.status === "pronto_para_retirada"
                ){
                    setAviso("Seu pedido está pronto! Já pode realizar a retirada.");
                }

                statusAnterior.current = dados.status;

                setPedido(dados);
                setErro("");

            } catch (error) {
                setErro("Não foi possível conectar ao servidor.");
            }
        }

        // Primeira consulta
        carregarPedido();

        // Consultas a cada 5 segundos
        const intervalo = setInterval(() => {
        carregarPedido();
        }, 5000);

        return () => clearInterval(intervalo);

    }, []);


    if(erro && !pedido){
        return <p>{erro}</p>;
    }

    if(!pedido) {
        return <p>Carregando acompanhamento do pedido...</p>;
    }

    //Etapas do pedido
    const etapas = [
        {
            status: "pedido_confirmado",
            titulo: "Pedido confirmado",
            descricao: "Seu pedido foi confirmado."
        },
        {
            status: "em_preparo",
            titulo: "Em preparo",
            descricao: "A cozinha está preparando seu pedido."
        },
        {
            status: "pronto_para_retirada",
            titulo: "Pronto para retirada",
            descricao: "Seu pedido está disponível no balcão."
        },
        {
            status: "retirado",
            titulo: "Pedido retirado",
            descricao: "Você já retirou seu pedido."
        }
    ];

    const indiceAtual = etapas.findIndex(
        (etapa) => etapa.status === pedido.status
    );

    return (
        <main className="main-content">

            {aviso &&  pedido.status !== "retirado" &&(
                <div className="order-notification">
                    <strong>🎉 Pedido pronto!</strong>
                    <p>{aviso}</p>
                </div>
            )}

            <div className="page-title">
                <h1>Acompanhe seu pedido</h1>
                <p>
                    {pedido.status === "retirado"
                    ? "Seu pedido já foi retirado. Obrigado por comprar conosco!"
                    : pedido.status === "pronto_para_retirada"
                    ? "Seu pedido está pronto! Já pode realizar a retirada."
                    : pedido.status === "em_preparo"
                    ? "A cozinha está preparando seu pedido. Acompanhe cada etapa."
                    : "Seu pedido foi confirmado. Em breve começará a preparação."}
                </p>
            </div>

            <div className="order-panels">

                <section className="tracking-card">

                    {pedido.status === "retirado" ? (
                        <div className="preparation-time">
                            <div className="clock-icon">✓</div>

                            <div>
                                <small>STATUS DO PEDIDO</small>
                                <strong>Pedido retirado com sucesso!</strong>
                            </div>
                        </div>
                    ) : (
                        <div className="preparation-time">
                            <div className="clock-icon">◷</div>

                            <div>
                                <small>PREVISÃO</small>
                                <strong>Pronto em {pedido.previsao}</strong>
                            </div>
                        </div>
                    )}

                    <div className="timeline">

                        {etapas.map((etapa, index) => {

                            let classe = "";

                            if (index < indiceAtual) {
                                classe = "completed";
                            } else if (index === indiceAtual) {
                                classe = "current";
                            }

                            return (
                                <div
                                    className={`timeline-item ${classe}`}
                                    key={etapa.status}
                                >
                                    <div className="timeline-icon">
                                        {index < indiceAtual
                                            ? "✓"
                                            : index === indiceAtual
                                            ? "●"
                                            : ""}
                                    </div>

                                    <div className="timeline-text">
                                        <strong>{etapa.titulo}</strong>
                                        <p>{etapa.descricao}</p>
                                    </div>
                                </div>
                            );
                        })}

                    </div>

                </section>

                <PickupCode pedido={pedido}/>

            </div>

        </main>
    );
}

export default OrderTracking;
