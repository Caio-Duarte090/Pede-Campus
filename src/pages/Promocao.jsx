import React, { useState, useEffect } from 'react';
import Modal from '../components/Modal';
import './Promocao.css';

export default function Promocoes() {
  const [promotions, setPromotions] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    discount: '',
    statusLabel: 'ATIVA ATÉ 30/06',
    description: '',
    theme: 'yellow',
  });

  // Buscar promoções do back-end ao carregar
  useEffect(() => {
    fetch('http://localhost:3001/api/promocoes')
      .then((res) => res.json())
      .then((data) => setPromotions(data))
      .catch((err) => console.error('Erro ao buscar promoções:', err));
  }, []);

  const openCreateModal = () => {
    setEditingPromo(null);
    setFormData({
      title: '',
      discount: '15%',
      statusLabel: 'ATIVA ATÉ 30/06',
      description: '',
      theme: 'yellow',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (promo) => {
    setEditingPromo(promo);
    setFormData({
      title: promo.title,
      discount: promo.discount,
      statusLabel: promo.statusLabel,
      description: promo.description,
      theme: promo.theme,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (editingPromo) {
      // Atualizar via PUT
      try {
        const response = await fetch(`http://localhost:3001/api/promocoes/${editingPromo.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
        const updated = await response.json();
        setPromotions(promotions.map((item) => (item.id === updated.id ? updated : item)));
      } catch (err) {
        console.error('Erro ao atualizar promoção:', err);
      }
    } else {
      // Criar via POST
      try {
        const response = await fetch('http://localhost:3001/api/promocoes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
        const created = await response.json();
        setPromotions([created, ...promotions]);
      } catch (err) {
        console.error('Erro ao criar promoção:', err);
      }
    }
    setIsModalOpen(false);
  };

  const handleDelete = async (id) => {
    try {
      await fetch(`http://localhost:3001/api/promocoes/${id}`, { method: 'DELETE' });
      setPromotions(promotions.filter((promo) => promo.id !== id));
    } catch (err) {
      console.error('Erro ao excluir promoção:', err);
    }
  };

  return (
    <div className="promocoes-container">
      {/* Cabeçalho da página */}
      <div className="promocoes-header">
        <div>
          <h1 className="promocoes-title">Promoções</h1>
          <p className="promocoes-subtitle">
            Crie descontos por período e acompanhe as campanhas ativas.
          </p>
        </div>

        <button className="btn-nova-promocao" onClick={openCreateModal}>
          <span className="plus-icon">+</span> Nova promoção
        </button>
      </div>

      {/* Grade de Cards */}
      <div className="promocoes-grid">
        {promotions.map((promo) => (
          <div
            key={promo.id}
            className={`promo-card theme-${promo.theme} ${
              promo.isFinished ? 'promo-finished' : ''
            }`}
          >
            {promo.theme === 'yellow' && <div className="card-circle-bg" />}

            <div className="promo-card-content">
              <span className="promo-discount">{promo.discount}</span>
              <span className="promo-status">{promo.statusLabel}</span>
              <h2 className="promo-name">{promo.title}</h2>
              <p className="promo-desc">{promo.description}</p>
            </div>

            <div className="promo-actions">
              <button className="btn-secondary" onClick={() => openEditModal(promo)}>
                {promo.isFinished ? 'Ver dados' : 'Editar'}
              </button>
              <button className="btn-danger-soft" onClick={() => handleDelete(promo.id)}>
                Excluir
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal de Nova Promoção / Edição */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingPromo ? 'Detalhes / Editar promoção' : 'Criar nova promoção'}
      >
        <form className="modal-form" onSubmit={handleSave}>
          <div className="form-group">
            <label>Nome da campanha</label>
            <input
              type="text"
              required
              placeholder="Ex: Intervalo econômico"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Desconto</label>
              <input
                type="text"
                required
                placeholder="Ex: 15%"
                value={formData.discount}
                onChange={(e) => setFormData({ ...formData, discount: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Cor do destaque</label>
              <select
                value={formData.theme}
                onChange={(e) => setFormData({ ...formData, theme: e.target.value })}
              >
                <option value="yellow">Amarelo (Ativa)</option>
                <option value="red">Vermelho (Agendada)</option>
                <option value="purple">Roxo (Encerrada)</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Período / Status</label>
            <input
              type="text"
              required
              placeholder="Ex: ATIVA ATÉ 30/06 ou AGENDADA"
              value={formData.statusLabel}
              onChange={(e) => setFormData({ ...formData, statusLabel: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label>Descrição da regra</label>
            <textarea
              rows="2"
              required
              placeholder="Ex: 15% de desconto em todos os combos."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn-modal-save">
              {editingPromo ? 'Salvar alterações' : 'Criar promoção'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}