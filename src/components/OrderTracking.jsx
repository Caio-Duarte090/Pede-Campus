
import { useEffect, useRef, useState } from "react";
import PickupCode from "./PickupCode";
import BrandLogo from "./BrandLogo.jsx";
import { buscarPedido } from "../services/api";

function OrderTracking({ orderId }) {
    const [pedido, setPedido] = useState(null);
    const [erro, setErro] = useState("");
    const [aviso, setAviso] = useState("");
    const [carregando, setCarregando] = useState(true);

    const statusAnterior = useRef("");

    const pedidoId = orderId || sessionStorage.getItem("ultimoPedidoId");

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

                const statusAtual = dados.status === "concluido" ? "concluido" : dados.preparationStatus || dados.status;

                if (
                    statusAnterior.current !== "" &&
                    statusAnterior.current !== "pronto" &&
                    statusAtual === "pronto"
                ) {
                    setAviso(
                        "Seu pedido está pronto! Já pode realizar a retirada."
                    );
                }

                statusAnterior.current = statusAtual;
                setPedido(dados);
                setErro("");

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
            status: "concluido",
            titulo: "Retirada confirmada",
            descricao: "O estabelecimento confirmou a entrega."
        }
    ];

    const statusAtual = pedido.status === "concluido" ? "concluido" : pedido.preparationStatus || pedido.status;
    const estornado = pedido.paymentStatus === "estornado";
    const aguardandoPagamento = pedido.status === "aguardando_pagamento" && pedido.paymentStatus !== "aprovado";
    const podeRetomar = aguardandoPagamento && ["pendente", "vencido"].includes(pedido.paymentStatus)
        && ["pix", "cartao"].includes(pedido.paymentMethod);

    const cancelado =
        ["cancelado", "canceled", "cancelled"].includes(String(pedido.status).toLowerCase()) ||
        ["cancelado", "canceled", "cancelled"].includes(String(statusAtual).toLowerCase());

    const indiceAtual = aguardandoPagamento || estornado ? -1 : etapas.findIndex(
        (etapa) => etapa.status === statusAtual
    );

    let mensagemStatus = "";

    if (cancelado) {
        mensagemStatus = "Seu pedido foi cancelado.";
    } else if (estornado) {
        mensagemStatus = "O pagamento deste pedido foi estornado.";
    } else if (statusAtual === "concluido") {
        mensagemStatus = "A retirada foi confirmada pelo estabelecimento.";
    } else if (aguardandoPagamento) {
        mensagemStatus = "O pedido aguarda confirmação do pagamento.";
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
            <a className="app-brand" href="#/" aria-label="PedeCampus"><BrandLogo /></a>

            {aviso && statusAtual === "pronto" && !estornado && (
                <div className="order-notification">
                    <strong>🎉 Pedido pronto!</strong>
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
                {podeRetomar && <a className="back-button" href={'#/checkout/asaas/' + pedido.orderId}>Retomar pagamento de teste</a>}
            </div>

            <div className="order-panels">

                <section className="tracking-card">

                    <div className="preparation-time">
                        <div className="clock-icon">
                            {cancelado
                                ? "!"
                                : statusAtual === "pronto"
                                ? "✓"
                                : "◷"}
                        </div>

                        <div>
                            <small>STATUS DO PEDIDO</small>
                            <strong>
                                {cancelado
                                    ? "Pedido cancelado"
                                    : estornado
                                    ? "Pagamento estornado"
                                    : statusAtual === "concluido"
                                    ? "Retirada confirmada"
                                    : aguardandoPagamento
                                    ? "Aguardando pagamento"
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
