import { Router } from 'express';

const router = Router();

let promocoes = [
  { id: 1, discount: '15%', statusLabel: 'ATIVA ATÉ 30/06', title: 'Intervalo econômico', description: '15% de desconto em todos os combos.', theme: 'yellow', isFinished: false },
  { id: 2, discount: '10%', statusLabel: 'AGENDADA', title: 'Sexta do café', description: '10% de desconto em bebidas às sextas.', theme: 'red', isFinished: false },
  { id: 3, discount: '20%', statusLabel: 'ENCERRADA', title: 'Semana acadêmica', description: 'Campanha encerrada em 12/05.', theme: 'purple', isFinished: true },
];

// Listar promoções
router.get('/', (req, res) => {
  res.json(promocoes);
});

// Criar nova promoção
router.post('/', (req, res) => {
  const novaPromocao = {
    id: Date.now(),
    ...req.body,
    isFinished: req.body.statusLabel?.toUpperCase().includes('ENCERRADA') || false,
  };
  promocoes.unshift(novaPromocao);
  res.status(201).json(novaPromocao);
});

// Atualizar promoção
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const index = promocoes.findIndex((p) => p.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Promoção não encontrada' });
  }

  promocoes[index] = {
    ...promocoes[index],
    ...req.body,
    isFinished: req.body.statusLabel?.toUpperCase().includes('ENCERRADA') || false,
  };
  res.json(promocoes[index]);
});

// Excluir promoção
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  promocoes = promocoes.filter((p) => p.id !== id);
  res.status(204).send();
});

export default router;