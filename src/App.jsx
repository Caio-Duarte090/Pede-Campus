
import { useState } from "react";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import OrderTracking from "./components/OrderTracking";
import "./App.css";

function App() {
    const [campusSelecionado, setCampusSelecionado] = useState({
        id: 1,
        nome: "Campus Central",
        endereco: "Rua das Palmeiras, 100"
    });

    return (
        <div>
            {/* MENU LATERAL */}
            <Sidebar />

            {/* CABEÇALHO COM SELEÇÃO DE CAMPUS */}
            <Header
                campusSelecionado={campusSelecionado}
                setCampusSelecionado={setCampusSelecionado}
            />

            {/* ACOMPANHAMENTO E HISTÓRICO DO PEDIDO */}
            <OrderTracking />
        </div>
    );
}

export default App;
