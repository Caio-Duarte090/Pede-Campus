import { Router } from 'express';

const router = Router();

let estoque = [
  { id: 1, product: 'Combos universitários', category: 'Combos', quantityNum: 32, update: 'Hoje, 10:30' },
  { id: 2, product: 'Bowl da casa', category: 'Refeições', quantityNum: 8, update: 'Hoje, 10:22' },
  { id: 3, product: 'Salgado + suco', category: 'Combos', quantityNum: 5, update: 'Hoje, 09:55' },
  { id: 4, product: 'Café gelado', category: 'Bebidas', quantityNum: 0, update: 'Ontem, 18:10' },
];

// Listar estoque
router.get('/', (req, res) => {
  res.json(estoque);
});

// Atualizar quantidade de um item no estoque
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const { quantityNum } = req.body;
  const index = estoque.findIndex((item) => item.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Item de estoque não encontrado' });
  }

  const now = new Date();
  const timeStr = `Hoje, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  estoque[index] = {
    ...estoque[index],
    quantityNum: Math.max(0, Number(quantityNum)),
    update: timeStr,
  };

  res.json(estoque[index]);
});

export default router;