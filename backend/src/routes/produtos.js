import { Router } from 'express';

const router = Router();

let produtos = [
  { id: 1, name: 'Combo universitário', category: 'COMBOS', description: 'Hambúrguer artesanal, batata e bebida', price: 'R$ 24,90', status: 'Ativo' },
  { id: 2, name: 'Bowl da casa', category: 'REFEIÇÕES', description: 'Arroz, frango grelhado e vegetais frescos', price: 'R$ 21,50', status: 'Ativo' },
  { id: 3, name: 'Salgado + suco', category: 'COMBOS', description: 'Escolha seu salgado e um suco natural', price: 'R$ 12,90', status: 'Ativo' },
  { id: 4, name: 'Café gelado', category: 'BEBIDAS', description: 'Café, leite e calda especial da casa', price: 'R$ 9,50', status: 'Pausado' },
];

// Listar todos os produtos
router.get('/', (req, res) => {
  res.json(produtos);
});

// Cadastrar novo produto
router.post('/', (req, res) => {
  const { name, category, description, price, status } = req.body;
  const novoProduto = {
    id: Date.now(),
    name,
    category,
    description,
    price,
    status: status || 'Ativo',
  };
  produtos.unshift(novoProduto);
  res.status(201).json(novoProduto);
});

// Editar produto existente
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const index = produtos.findIndex((p) => p.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Produto não encontrado' });
  }

  produtos[index] = { ...produtos[index], ...req.body };
  res.json(produtos[index]);
});

// Excluir produto
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  produtos = produtos.filter((p) => p.id !== id);
  res.status(204).send();
});

export default router;