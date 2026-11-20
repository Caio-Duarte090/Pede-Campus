import React, { useState, useEffect } from 'react';
import Modal from '../components/Modal';
import './Produtos.css';

export default function Produtos() {
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('TODAS');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    category: 'COMBOS',
    description: '',
    price: '',
    status: 'Ativo',
  });

  // Buscar produtos do back-end ao carregar a página
  useEffect(() => {
    fetch('http://localhost:3001/api/produtos')
      .then((res) => res.json())
      .then((data) => setProducts(data))
      .catch((err) => console.error('Erro ao buscar produtos:', err));
  }, []);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({ name: '', category: 'COMBOS', description: '', price: 'R$ ', status: 'Ativo' });
    setIsModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      category: product.category,
      description: product.description,
      price: product.price,
      status: product.status,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const statusType = formData.status === 'Ativo' ? 'success' : 'paused';

    if (editingProduct) {
      // Atualizar via PUT
      try {
        const response = await fetch(`http://localhost:3001/api/produtos/${editingProduct.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
        const updated = await response.json();
        setProducts(products.map((item) => (item.id === updated.id ? { ...updated, statusType } : item)));
      } catch (err) {
        console.error('Erro ao atualizar produto:', err);
      }
    } else {
      // Criar via POST
      try {
        const response = await fetch('http://localhost:3001/api/produtos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
        const created = await response.json();
        setProducts([{ ...created, statusType }, ...products]);
      } catch (err) {
        console.error('Erro ao criar produto:', err);
      }
    }
    setIsModalOpen(false);
  };

  const handleDelete = async (id) => {
    try {
      await fetch(`http://localhost:3001/api/produtos/${id}`, { method: 'DELETE' });
      setProducts(products.filter((item) => item.id !== id));
    } catch (err) {
      console.error('Erro ao excluir produto:', err);
    }
  };

  const filteredProducts = products.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'TODAS' || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="produtos-container">
      <div className="produtos-header">
        <div>
          <h1 className="produtos-title">Produtos</h1>
          <p className="produtos-subtitle">Cadastre, edite e organize os itens disponíveis no seu cardápio.</p>
        </div>
        <button className="btn-cadastrar-produto" onClick={openCreateModal}>
          <span className="plus-icon">+</span> Cadastrar produto
        </button>
      </div>

      <div className="produtos-filters-bar">
        <div className="search-box">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="Buscar produto"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          className="btn-categories-filter"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
        >
          <option value="TODAS">Todas as categorias</option>
          <option value="COMBOS">COMBOS</option>
          <option value="REFEIÇÕES">REFEIÇÕES</option>
          <option value="BEBIDAS">BEBIDAS</option>
        </select>
      </div>

      <div className="produtos-table-card">
        <div className="produtos-list">
          {filteredProducts.map((item) => {
            const statusType = item.status === 'Ativo' ? 'success' : 'paused';
            return (
              <div key={item.id} className="produto-row">
                <div className="produto-info-group">
                  <div className="produto-thumbnail" />
                  <div className="produto-text-details">
                    <span className="produto-category-tag">{item.category}</span>
                    <h3 className="produto-name">{item.name}</h3>
                    <p className="produto-desc">{item.description}</p>
                  </div>
                </div>

                <div className="produto-meta-group">
                  <span className="produto-price">{item.price}</span>
                  <span className={`badge-status badge-${statusType}`}>{item.status}</span>
                  <div className="produto-row-actions">
                    <button className="btn-secondary" onClick={() => openEditModal(item)}>Editar</button>
                    <button className="btn-danger-soft" onClick={() => handleDelete(item.id)}>Excluir</button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredProducts.length === 0 && <div className="produtos-empty">Nenhum produto encontrado.</div>}
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingProduct ? 'Editar produto' : 'Cadastrar novo produto'}>
        <form className="modal-form" onSubmit={handleSave}>
          <div className="form-group">
            <label>Nome do produto</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Categoria</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                <option value="COMBOS">COMBOS</option>
                <option value="REFEIÇÕES">REFEIÇÕES</option>
                <option value="BEBIDAS">BEBIDAS</option>
              </select>
            </div>
            <div className="form-group">
              <label>Preço</label>
              <input
                type="text"
                required
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              />
            </div>
          </div>
          <div className="form-group">
            <label>Descrição</label>
            <textarea
              rows="2"
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Status</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            >
              <option value="Ativo">Ativo</option>
              <option value="Pausado">Pausado</option>
            </select>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-modal-cancel" onClick={() => setIsModalOpen(false)}>Cancelar</button>
            <button type="submit" className="btn-modal-save">{editingProduct ? 'Salvar alterações' : 'Cadastrar'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}