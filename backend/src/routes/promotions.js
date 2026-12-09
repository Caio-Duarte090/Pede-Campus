import { Router } from 'express';
import { pool } from '../db/pool.js';
import { isCalendarDate } from '../services/calendarDate.js';
const router = Router({ mergeParams: true });
const validId = value => /^[1-9]\d*$/.test(String(value)) && Number(value) <= 2147483647;
function companyAccess(req, res) {
  const id = Number(req.params.empresaId);
  if (!validId(req.params.empresaId)) { res.status(400).json({ error: 'Loja inválida.' }); return null; }
  if (req.auth?.role !== 'company' || req.auth.companyId !== id) { res.status(403).json({ error: 'Acesso permitido somente à própria loja.' }); return null; }
  return id;
}
router.get('/', async (req, res) => {
  const companyId = Number(req.params.empresaId);
  if (!validId(req.params.empresaId)) return res.status(400).json({ error: 'Loja inválida.' });
  try {
    const { rows } = await pool.query(`SELECT id_promocao AS "promotionId", nome AS title, percentual_desconto AS discount, data_inicio AS "startDate", data_fim AS "endDate" FROM PROMOCAO WHERE FK_ESTABELECIMENTO_id_empresa=$1 AND ativo=TRUE AND CURRENT_DATE BETWEEN data_inicio AND data_fim ORDER BY id_promocao`, [companyId]);
    res.json(rows.map(x => ({ ...x, discount: Number(x.discount) })));
  } catch { res.status(500).json({ error: 'Não foi possível consultar promoções.' }); }
});
router.get('/gerenciamento', async (req, res) => {
  const id = companyAccess(req, res); if (!id) return;
  try { const { rows } = await pool.query(`SELECT id_promocao AS "promotionId", nome AS title, percentual_desconto AS discount, data_inicio AS "startDate", data_fim AS "endDate", ativo AS active FROM PROMOCAO WHERE FK_ESTABELECIMENTO_id_empresa=$1 ORDER BY id_promocao DESC`, [id]); res.json(rows.map(x => ({...x, discount:Number(x.discount)}))); }
  catch { res.status(500).json({ error: 'Não foi possível consultar promoções.' }); }
});
router.post('/', async (req, res) => {
  const id = companyAccess(req, res); if (!id) return;
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const discount = Number(req.body?.discount); const startDate = req.body?.startDate; const endDate = req.body?.endDate;
  if (!title || title.length > 100 || !Number.isFinite(discount) || discount <= 0 || discount > 90 || !isCalendarDate(startDate) || !isCalendarDate(endDate) || endDate < startDate) return res.status(400).json({ error: 'Informe nome, desconto e período válidos.' });
  try { const { rows } = await pool.query(`INSERT INTO PROMOCAO (nome, percentual_desconto, data_inicio, data_fim, ativo, FK_ESTABELECIMENTO_id_empresa) VALUES ($1,$2,$3,$4,TRUE,$5) RETURNING id_promocao AS "promotionId", nome AS title, percentual_desconto AS discount, data_inicio AS "startDate", data_fim AS "endDate", ativo AS active`, [title, discount, startDate, endDate, id]); res.status(201).json({...rows[0], discount:Number(rows[0].discount)}); }
  catch { res.status(500).json({ error: 'Não foi possível cadastrar a promoção.' }); }
});
router.delete('/:promotionId', async (req, res) => {
  const id = companyAccess(req, res); if (!id) return;
  if (!validId(req.params.promotionId)) return res.status(400).json({ error: 'Promoção inválida.' });
  try { const result = await pool.query('UPDATE PROMOCAO SET ativo=FALSE WHERE id_promocao=$1 AND FK_ESTABELECIMENTO_id_empresa=$2 RETURNING id_promocao', [Number(req.params.promotionId), id]); if (!result.rowCount) return res.status(404).json({ error: 'Promoção não encontrada.' }); res.json({ message: 'Promoção desativada.' }); }
  catch { res.status(500).json({ error: 'Não foi possível excluir a promoção.' }); }
});
export default router;
