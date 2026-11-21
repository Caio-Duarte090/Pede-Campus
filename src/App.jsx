import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import OrderTracking from "./components/OrderTracking";
import "./App.css";

function App(){
  return(
    <div>

        {/* MENU LATERAL */}
        <Sidebar/>


        {/* CABEÇALHO */}
        <Header/>

        {/* ACOMPANHAMENTO DO PEDIDO */}
        <OrderTracking/>
    </div>
  );
}

export default App;