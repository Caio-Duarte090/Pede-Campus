
import { useEffect, useRef, useState } from "react";
import PickupCode from "./PickupCode";
import { buscarPedido } from "../services/api";

function OrderTracking() {
    const [pedido, setPedido] = useState(null);
    const [erro, setErro] = useState("");
    const [aviso, setAviso] = useState("");
    const [carregando, setCarregando] = useState(true);

    const statusAnterior = useRef("");

    const pedidoId = sessionStorage.getItem("ultimoPedidoId");

    useEffect(() => {
        let ativo = true;

        async function carregarPedido() {
            if (!pedidoId) {
                setErro("Nenhum pedido recente foi encontrado. Faça um pedido para acompanhar.");
                setCarregando(false);
                return;
            }

            try {
                const dados = await buscarPedido(pedidoId);

                if (!ativo) return;

                const statusAtual = dados.preparationStatus || dados.status;

                if (
                    statusAnterior.current !== "" &&
                    statusAnterior.current !== "pronto" &&
                    statusAtual === "pronto"
                ) {
                    setAviso(
                        "Seu pedido está pronto! Já pode realizar a retirada."
                    );
                }

                if (
                    statusAnterior.current !== "" &&
                    statusAnterior.current !== "retirado" &&
                    statusAtual === "retirado"
                ) {
                    setAviso("Seu pedido foi retirado com sucesso!");
                }

                statusAnterior.current = statusAtual;
                setPedido(dados);
                setErro("");

                try {
                    const savedOrders = JSON.parse(
                        localStorage.getItem("pedeCampusPedidos") || "[]"
                    );

                    if (Array.isArray(savedOrders)) {
                        localStorage.setItem(
                            "pedeCampusPedidos",
                            JSON.stringify(
                                savedOrders.map((item) =>
                                    String(item.orderId) === String(dados.orderId)
                                        ? {
                                            ...item,
                                            ...dados,
                                            status: dados.status || statusAtual
                                        }
                                        : item
                                )
                            )
                        );
                    }
                } catch {
                    // O acompanhamento continua funcionando mesmo sem armazenamento local.
                }
            } catch (error) {
                if (ativo) {
                    setErro(
                        error.message ||
                        "Não foi possível conectar ao servidor."
                    );
                }
            } finally {
                if (ativo) {
                    setCarregando(false);
                }
            }
        }

        carregarPedido();

        const intervalo = setInterval(carregarPedido, 10000);

        return () => {
            ativo = false;
            clearInterval(intervalo);
        };
    }, [pedidoId]);

    if (carregando && !pedido) {
        return (
            <main className="main-content">
                <p>Carregando acompanhamento do pedido...</p>
            </main>
        );
    }

    if (erro && !pedido) {
        return (
            <main className="main-content">
                <div className="page-title">
                    <h1>Acompanhe seu pedido</h1>
                    <p>{erro}</p>
                </div>

                <button
                    className="back-button"
                    onClick={() => window.location.reload()}
                >
                    Tentar novamente
                </button>
            </main>
        );
    }

    const etapas = [
        {
            status: "recebido",
            titulo: "Pedido recebido",
            descricao: "Seu pedido foi recebido pelo estabelecimento."
        },
        {
            status: "em_preparo",
            titulo: "Em preparo",
            descricao: "A cozinha está preparando seu pedido."
        },
        {
            status: "pronto",
            titulo: "Pronto para retirada",
            descricao: "Seu pedido está disponível no balcão."
        },
        {
            status: "retirado",
            titulo: "Retirado",
            descricao: "Seu pedido foi retirado com sucesso!"
        }
    ];

    const statusAtual = pedido.preparationStatus || pedido.status;

    const cancelado =
        ["cancelado", "canceled", "cancelled"].includes(String(pedido.status).toLowerCase()) ||
        ["cancelado", "canceled", "cancelled"].includes(String(statusAtual).toLowerCase());

    const indiceAtual = etapas.findIndex(
        (etapa) => etapa.status === statusAtual
    );

    let mensagemStatus = "";

    if (cancelado) {
        mensagemStatus = "Seu pedido foi cancelado.";
    } else if (statusAtual === "retirado") {
        mensagemStatus = "Seu pedido foi retirado com sucesso!";
    } else if (statusAtual === "pronto") {
        mensagemStatus = "Seu pedido está pronto! Já pode realizar a retirada.";
    } else if (statusAtual === "em_preparo") {
        mensagemStatus = "A cozinha está preparando seu pedido.";
    } else {
        mensagemStatus = "Seu pedido foi recebido e aguarda preparação.";
    }

    const numeroPedido = `PC-${String(pedido.orderId).padStart(4, "0")}`;

    return (
        <main className="main-content">

            {aviso && (statusAtual === "pronto" || statusAtual === "retirado") && (
                <div className="order-notification">
                    <strong>
                        {statusAtual === "retirado"
                            ? "Pedido retirado!"
                            : "🎉 Pedido pronto!"}
                    </strong>
                    <p>{aviso}</p>
                </div>
            )}

            {erro && (
                <div className="order-notification">
                    <strong>Atenção</strong>
                    <p>{erro} Tentaremos consultar novamente.</p>
                </div>
            )}

            <div className="page-title">
                <small className="order-number">
                    PEDIDO #{numeroPedido}
                </small>

                <h1>Acompanhe seu pedido</h1>
                <p>{mensagemStatus}</p>
            </div>

            <div className="order-panels">

                <section className="tracking-card">

                    <div className="preparation-time">
                        <div className="clock-icon">
                            {cancelado
                                ? "!"
                                : statusAtual === "pronto" || statusAtual === "retirado"
                                ? "✓"
                                : "◷"}
                        </div>

                        <div>
                            <small>STATUS DO PEDIDO</small>
                            <strong>
                                {cancelado
                                    ? "Pedido cancelado"
                                    : statusAtual === "retirado"
                                    ? "Pedido retirado!"
                                    : statusAtual === "pronto"
                                    ? "Pronto para retirada!"
                                    : statusAtual === "em_preparo"
                                    ? "Seu pedido está em preparo"
                                    : "Aguardando preparação"}
                            </strong>
                        </div>
                    </div>

                    {cancelado ? (
                        <div className="order-notification">
                            <strong>Pedido cancelado</strong>
                            <p>
                                Entre em contato com o estabelecimento
                                caso tenha dúvidas.
                            </p>
                        </div>
                    ) : (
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
                    )}

                </section>

                <PickupCode pedido={pedido} />

            </div>
        </main>
    );
}

export default OrderTracking;
