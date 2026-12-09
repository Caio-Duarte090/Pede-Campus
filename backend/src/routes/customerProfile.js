import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const columns = 'nome, email, telefone, matricula, fk_campus_id_campus AS "campusId"';
const clean = value => typeof value === 'string' ? value.trim() : '';

router.use((request, response, next) => {
  const customerId = request.auth?.customerId;
  if (request.auth?.role !== 'customer' || !Number.isInteger(customerId) || customerId < 1 || customerId > 2147483647) {
    return response.status(401).json({ error: 'Entre com sua conta para acessar o perfil.' });
  }
  response.set('Cache-Control', 'no-store');
  return next();
});

router.get('/', async (request, response) => {
  try {
    const { rows: [profile] } = await pool.query(
      'SELECT ' + columns + ' FROM CLIENTE WHERE id_cliente = $1',
      [request.auth.customerId],
    );
    if (!profile) return response.status(404).json({ error: 'Perfil não encontrado.' });
    return response.json(profile);
  } catch {
    console.error('Customer profile retrieval failed');
    return response.status(500).json({ error: 'Não foi possível consultar o perfil.' });
  }
});

router.patch('/', async (request, response) => {
  const body = request.body ?? {};
  const name = clean(body.nome);
  const email = clean(body.email).toLowerCase();
  const phone = clean(body.telefone);
  const registration = clean(body.matricula);
  const campusId = Number(body.campusId);
  if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150 ||
      phone.length > 20 || registration.length > 40 ||
      !Number.isInteger(campusId) || campusId < 1 || campusId > 2147483647) {
    return response.status(400).json({ error: 'Confira os dados e o campus do perfil.' });
  }
  try {
    const { rows: [profile] } = await pool.query(
      `UPDATE CLIENTE SET nome = $1, email = $2, telefone = $3, matricula = $4, fk_campus_id_campus = $5
        WHERE id_cliente = $6 RETURNING ${columns}`,
      [name, email, phone || null, registration || null, campusId, request.auth.customerId],
    );
    if (!profile) return response.status(404).json({ error: 'Perfil não encontrado.' });
    return response.json(profile);
  } catch (error) {
    if (error.code === '23505') return response.status(409).json({ error: 'Esse e-mail já está cadastrado.' });
    if (error.code === '23503') return response.status(400).json({ error: 'O campus selecionado não existe.' });
    console.error('Customer profile update failed', error.code || error.name);
    return response.status(500).json({ error: 'Não foi possível salvar o perfil.' });
  }
});

export default router;
