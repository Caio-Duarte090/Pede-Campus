import React, { useState, useEffect } from 'react';
import Modal from '../components/Modal';
import './Estoque.css';

export default function Estoque() {
  const [inventory, setInventory] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [newQuantity, setNewQuantity] = useState('');

  // Buscar dados de estoque do back-end ao carregar
  useEffect(() => {
    fetch('http://localhost:3001/api/estoque')
      .then((res) => res.json())
      .then((data) => {
        setInventory(data);
        if (data.length > 0) setSelectedId(data[0].id);
      })
      .catch((err) => console.error('Erro ao buscar estoque:', err));
  }, []);

  const getStatusInfo = (qty) => {
    if (qty === 0) return { label: 'Esgotado', type: 'danger' };
    if (qty <= 10) return { label: 'Estoque baixo', type: 'warning' };
    return { label: 'Disponível', type: 'success' };
  };

  const openModalWithProduct = (item = inventory[0]) => {
    if (!item) return;
    setSelectedId(item.id);
    setNewQuantity(item.quantityNum);
    setIsModalOpen(true);
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch(`http://localhost:3001/api/estoque/${selectedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantityNum: Number(newQuantity) }),
      });
      const updatedItem = await response.json();

      setInventory(
        inventory.map((item) => (item.id === updatedItem.id ? updatedItem : item))
      );
      setIsModalOpen(false);
    } catch (err) {
      console.error('Erro ao atualizar estoque:', err);
    }
  };

  const lowStockCount = inventory.filter((item) => item.quantityNum <= 10).length;

  return (
    <div className="estoque-container">
      {/* Cabeçalho */}
      <div className="estoque-header">
        <div>
          <h1 className="estoque-title">Estoque</h1>
          <p className="estoque-subtitle">
            Acompanhe as quantidades e receba alertas antes que os itens acabem.
          </p>
        </div>

        <button className="btn-atualizar-estoque" onClick={() => openModalWithProduct()}>
          <span className="plus-icon">+</span> Atualizar estoque
        </button>
      </div>

      {/* Alerta Dinâmico de Estoque Baixo */}
      {lowStockCount > 0 && (
        <div className="estoque-alert-banner">
          <div className="alert-icon-wrapper">⚠️</div>
          <div className="alert-text-content">
            <strong>
              {lowStockCount} {lowStockCount === 1 ? 'produto com estoque baixo' : 'produtos com estoque baixo'}
            </strong>
            <span>Atualize as quantidades para evitar pedidos indisponíveis.</span>
          </div>
        </div>
      )}

      {/* Tabela de Produtos */}
      <div className="estoque-table-card">
        <table className="estoque-table">
          <thead>
            <tr>
              <th>PRODUTO</th>
              <th>CATEGORIA</th>
              <th>QUANTIDADE</th>
              <th>STATUS</th>
              <th>ATUALIZAÇÃO</th>
            </tr>
          </thead>
          <tbody>
            {inventory.map((item) => {
              const status = getStatusInfo(item.quantityNum);
              return (
                <tr
                  key={item.id}
                  onClick={() => openModalWithProduct(item)}
                  style={{ cursor: 'pointer' }}
                  title="Clique para atualizar a quantidade"
                >
                  <td className="product-name">{item.product}</td>
                  <td className="text-muted">{item.category}</td>
                  <td className="text-muted">{item.quantityNum} un.</td>
                  <td>
                    <span className={`badge-status badge-${status.type}`}>
                      {status.label}
                    </span>
                  </td>
                  <td className="text-muted">{item.update}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal de Atualização de Estoque */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Atualizar estoque"
      >
        <form className="modal-form" onSubmit={handleSaveStock}>
          <div className="form-group">
            <label>Selecione o produto</label>
            <select
              value={selectedId}
              onChange={(e) => {
                const id = Number(e.target.value);
                setSelectedId(id);
                const found = inventory.find((i) => i.id === id);
                if (found) setNewQuantity(found.quantityNum);
              }}
            >
              {inventory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.product} ({item.category})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Nova quantidade (unidades)</label>
            <input
              type="number"
              min="0"
              required
              value={newQuantity}
              onChange={(e) => setNewQuantity(e.target.value)}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn-modal-save">
              Confirmar atualização
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}