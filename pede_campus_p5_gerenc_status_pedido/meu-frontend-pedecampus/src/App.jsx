import { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

function App() {
  const [pedidos, setPedidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [telaAtiva, setTelaAtiva] = useState('empresa');
  const [pedidoCliente, setPedidoCliente] = useState(null);
  const [idPedidoCliente, setIdPedidoCliente] = useState('');

  const buscarPedidos = async () => {
    try {
      const response = await axios.get('http://localhost:3000/api/empresa/1/pedidos');
      setPedidos(response.data);
      setLoading(false);
    } catch (error) { console.error(error); setLoading(false); }
  };

  useEffect(() => { buscarPedidos(); }, []);

  const aceitarPedido = async (id) => {
    await axios.patch(`http://localhost:3000/api/pedidos/${id}/status`, { novo_status: 'em_preparo' });
    buscarPedidos(); 
  };

  const recusarPedido = async (id) => {
    await axios.patch(`http://localhost:3000/api/pedidos/${id}/status`, { novo_status: 'cancelado' });
    buscarPedidos(); 
  };

  const avancarStatus = async (id) => {
    await axios.put(`http://localhost:3000/api/pedidos/${id}/avancar`);
    buscarPedidos(); 
  };

  const buscarPedidoCliente = async (e) => {
    e.preventDefault();
    if (!idPedidoCliente) return;
    try {
      const response = await axios.get(`http://localhost:3000/api/cliente/1/pedidos/${idPedidoCliente}`);
      setPedidoCliente(response.data);
    } catch (error) {
      alert("Pedido não encontrado para este cliente.");
      setPedidoCliente(null);
    }
  };

  // Retorna as classes CSS para as cores dos status
  const getStatusClass = (status) => {
    if (status === 'aguardando_pagamento') return 'status-badge status-aguardando_pagamento';
    if (status === 'em_preparo') return 'status-badge status-em_preparo';
    if (status === 'concluido') return 'status-badge status-concluido';
    return 'status-badge status-cancelado';
  };

  // === TELA DA EMPRESA ===
  if (telaAtiva === 'empresa') {
    return (
      <div className="container">
        <div className="header">
          <h1>Pedidos</h1>
          <button className="btn-ir" onClick={() => setTelaAtiva('cliente')}>
            Visão do Cliente
          </button>
        </div>
        
        {loading ? <p>Carregando...</p> : (
          <div className="lista-pedidos">
            {pedidos.map((pedido) => (
              <div key={pedido.id_pedido} className="pedido-card">
                <div className="pedido-info">
                  <h3>#{pedido.id_pedido} - {pedido.nome_cliente}</h3>
                  <p>{pedido.itens}</p>
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span className={getStatusClass(pedido.status)}>
                    {pedido.status.replace('_', ' ').toUpperCase()}
                  </span>
                  
                  <div className="pedido-acoes" style={{ marginLeft: '20px' }}>
                    {pedido.status === 'aguardando_pagamento' && (
                      <>
                        <button className="btn-acao btn-aceitar" onClick={() => aceitarPedido(pedido.id_pedido)}>Aceitar</button>
                        <button className="btn-acao btn-recusar" onClick={() => recusarPedido(pedido.id_pedido)}>Recusar</button>
                      </>
                    )}
                    {pedido.status === 'em_preparo' && (
                      <button className="btn-acao btn-pronto" onClick={() => avancarStatus(pedido.id_pedido)}>Atualizar</button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // === TELA DO CLIENTE ===
  return (
    <div className="container">
      <div className="header">
        <h1>Acompanhe seu pedido</h1>
        <button className="btn-voltar" onClick={() => setTelaAtiva('empresa')}>
          Voltar para Empresa
        </button>
      </div>

      <form onSubmit={buscarPedidoCliente} className="busca-cliente">
        <input 
          type="number" 
          placeholder="Digite o ID do Pedido (ex: 4)" 
          value={idPedidoCliente}
          onChange={(e) => setIdPedidoCliente(e.target.value)}
        />
        <button type="submit" className="btn-buscar">Buscar Pedido</button>
      </form>

      {pedidoCliente && (
        <div className="acompanhamento-container">
          
          <div className="info-pedido-cliente">
            <h2>Pedido #{pedidoCliente.id_pedido}</h2>
            <p>A cozinha já recebeu seu pedido. Acompanhe cada etapa até a retirada.</p>
            
            <div className="timeline">
              <div className="timeline-item">
                <div className={`timeline-icon ${pedidoCliente.status !== 'aguardando_pagamento' ? 'ativo' : ''}`}>✓</div>
                <div className="timeline-texto">
                  <h4>Pedido confirmado</h4>
                  <p>Pagamento aprovado</p>
                </div>
              </div>
              <div className="timeline-item">
                <div className={`timeline-icon ${['em_preparo', 'concluido'].includes(pedidoCliente.status) ? 'ativo' : ''}`}>✓</div>
                <div className="timeline-texto">
                  <h4>Em preparo</h4>
                  <p>A cozinha está preparando seu pedido</p>
                </div>
              </div>
              <div className="timeline-item">
                <div className={`timeline-icon ${pedidoCliente.status === 'concluido' ? 'ativo' : ''}`}>✓</div>
                <div className="timeline-texto">
                  <h4>Pronto para retirada</h4>
                  <p>Apresente o código no balcão</p>
                </div>
              </div>
            </div>
          </div>

          <div className="codigo-container">
            <p>CÓDIGO DE RETIRADA</p>
            <h1>{pedidoCliente.codigo_retirada}</h1>
            <p style={{ color: '#6b7280', textTransform: 'none', fontWeight: 'normal', letterSpacing: 'normal' }}>
              Apresente este código quando o pedido estiver pronto.
            </p>
          </div>

        </div>
      )}
    </div>
  );
}

export default App;