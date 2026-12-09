import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();

function requireCompany(request, response, next) {
  if (!request.auth || request.auth.role !== 'company' || !Number.isInteger(request.auth.companyId)) {
    response.status(403).json({ error: 'Acesso permitido somente para contas de empresa.' });
    return;
  }
  next();
}

function serialize(row) {
  return {
    companyId: Number(row.id_empresa),
    companyName: row.nome || '',
    cnpj: row.cnpj || '',
    email: row.email_comercial || '',
    phone: row.telefone || '',
    responsibleName: row.nome_responsavel || '',
    responsibleCpf: row.cpf_responsavel || '',
    location: row.localizacao_campus || '',
    openingHours: row.horario_funcionamento || '',
  };
}

router.get('/', requireCompany, async (request, response) => {
  try {
    const { rows } = await pool.query(`
      SELECT id_empresa, nome, cnpj, email_comercial, telefone,
             nome_responsavel, cpf_responsavel, localizacao_campus, horario_funcionamento
      FROM ESTABELECIMENTO WHERE id_empresa = $1 LIMIT 1
    `, [request.auth.companyId]);
    if (!rows.length) return response.status(404).json({ error: 'Empresa não encontrada.' });
    response.json(serialize(rows[0]));
  } catch {
    console.error('Company profile retrieval failed');
    response.status(500).json({ error: 'Não foi possível carregar os dados da empresa.' });
  }
});

router.patch('/', requireCompany, async (request, response) => {
  const body = request.body ?? {};
  const fields = {
    nome: typeof body.companyName === 'string' ? body.companyName.trim() : '',
    cnpj: typeof body.cnpj === 'string' ? body.cnpj.trim() : '',
    email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : '',
    phone: typeof body.phone === 'string' ? body.phone.trim() : '',
    responsible: typeof body.responsibleName === 'string' ? body.responsibleName.trim() : '',
    cpf: typeof body.responsibleCpf === 'string' ? body.responsibleCpf.trim() : '',
    location: typeof body.location === 'string' ? body.location.trim() : '',
    hours: typeof body.openingHours === 'string' ? body.openingHours.trim() : '',
  };
  if (!fields.nome || fields.nome.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email) || fields.email.length > 150 ||
      fields.cnpj.length > 20 || fields.phone.length > 20 || fields.responsible.length > 100 || fields.cpf.length > 20 ||
      fields.location.length > 255 || fields.hours.length > 100) {
    response.status(400).json({ error: 'Confira os dados informados e os limites de caracteres.' });
    return;
  }
  try {
    const { rows } = await pool.query(`
      UPDATE ESTABELECIMENTO
      SET nome = $1, cnpj = $2, email_comercial = $3, telefone = $4,
          nome_responsavel = $5, cpf_responsavel = $6,
          localizacao_campus = $7, horario_funcionamento = $8
      WHERE id_empresa = $9
      RETURNING id_empresa, nome, cnpj, email_comercial, telefone,
                nome_responsavel, cpf_responsavel, localizacao_campus, horario_funcionamento
    `, [fields.nome, fields.cnpj, fields.email, fields.phone, fields.responsible,
      fields.cpf, fields.location, fields.hours, request.auth.companyId]);
    if (!rows.length) return response.status(404).json({ error: 'Empresa não encontrada.' });
    response.json({ message: 'Dados da empresa atualizados.', empresa: serialize(rows[0]) });
  } catch (error) {
    if (error?.code === '23505') return response.status(409).json({ error: 'Este e-mail ou CNPJ já está sendo usado por outra empresa.' });
    console.error('Company profile update failed');
    response.status(500).json({ error: 'Não foi possível atualizar os dados da empresa.' });
  }
});

export default router;
