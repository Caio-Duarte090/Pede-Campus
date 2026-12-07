import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';

const router = Router();

const senhaJaCriptografada = senha =>
  typeof senha === 'string' && /^\$2[aby]\$\d{2}\$/.test(senha);

function gerarToken(payload) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET não configurado.');
  }

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: '8h',
  });
}

// Lista de campi
router.get('/campi', async (request, response) => {
  try {
    const { rows } = await pool.query(`
      SELECT id_campus, nome, localizacao
      FROM CAMPUS
      ORDER BY id_campus
    `);

    response.json(rows);
  } catch {
    console.error('Campus listing failed');
    response.status(500).json({ erro: 'Não foi possível carregar os campi.' });
  }
});

// Cadastro de cliente
router.post('/clientes', async (request, response) => {
  const { nome, email, telefone, senha, fk_campus_id_campus } =
    request.body ?? {};

  const nomeNormalizado = typeof nome === 'string' ? nome.trim() : '';
  const emailNormalizado = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const telefoneNormalizado = typeof telefone === 'string' ? telefone.trim() : '';
  const campusId = Number(fk_campus_id_campus);

  if (
    !nomeNormalizado ||
    nomeNormalizado.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado) ||
    emailNormalizado.length > 150 ||
    !telefoneNormalizado ||
    telefoneNormalizado.length > 20 ||
    typeof senha !== 'string' ||
    senha.length < 8 ||
    senha.length > 72 ||
    !Number.isInteger(campusId) ||
    campusId < 1
  ) {
    response.status(400).json({ erro: 'Confira os dados informados.' });
    return;
  }

  try {
    const existente = await pool.query(
      'SELECT id_cliente FROM CLIENTE WHERE LOWER(email) = $1 LIMIT 1',
      [emailNormalizado]
    );

    if (existente.rows.length > 0) {
      response.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
      return;
    }

    const senhaHash = await bcrypt.hash(senha, 12);

    const { rows } = await pool.query(`
      INSERT INTO CLIENTE
        (nome, senha, email, telefone, FK_CAMPUS_id_campus)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        id_cliente,
        nome,
        email,
        telefone,
        FK_CAMPUS_id_campus AS fk_campus_id_campus
    `, [nomeNormalizado, senhaHash, emailNormalizado, telefoneNormalizado, campusId]);

    response.status(201).json({
      mensagem: 'Conta criada com sucesso!',
      cliente: rows[0],
    });
  } catch (error) {
    if (error.code === '23503') {
      response.status(400).json({ erro: 'O campus selecionado não existe.' });
      return;
    }

    console.error('Customer registration failed');
    response.status(500).json({ erro: 'Não foi possível criar a conta.' });
  }
});

// Login de cliente
router.post('/login', async (request, response) => {
  const { email, senha } = request.body ?? {};

  if (
    typeof email !== 'string' ||
    typeof senha !== 'string' ||
    !email.trim() ||
    !senha ||
    email.length > 150 ||
    senha.length > 72
  ) {
    response.status(400).json({ erro: 'Informe e-mail e senha válidos.' });
    return;
  }

  try {
    const { rows } = await pool.query(`
      SELECT id_cliente, nome, senha, email, telefone,
             FK_CAMPUS_id_campus AS fk_campus_id_campus
      FROM CLIENTE
      WHERE LOWER(email) = $1
      LIMIT 1
    `, [email.trim().toLowerCase()]);

    if (rows.length === 0) {
      response.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }

    const cliente = rows[0];
    let senhaValida = false;

    if (senhaJaCriptografada(cliente.senha)) {
      senhaValida = await bcrypt.compare(senha, cliente.senha);
    } else {
      senhaValida = senha === cliente.senha;

      if (senhaValida) {
        const novaSenhaHash = await bcrypt.hash(senha, 12);
        await pool.query(
          'UPDATE CLIENTE SET senha = $1 WHERE id_cliente = $2',
          [novaSenhaHash, cliente.id_cliente]
        );
      }
    }

    if (!senhaValida) {
      response.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }

    delete cliente.senha;

    const token = gerarToken({
      customerId: Number(cliente.id_cliente),
      role: 'customer',
    });

    response.json({
      mensagem: 'Login realizado com sucesso!',
      token,
      cliente,
    });
  } catch {
    console.error('Customer login failed');
    response.status(500).json({ erro: 'Não foi possível realizar o login.' });
  }
});


// Perfil do cliente autenticado
router.get('/cliente/perfil', async (request, response) => {
  const customerId = request.auth?.customerId;

  if (!Number.isInteger(customerId)) {
    return response.status(401).json({ erro: 'Faça login como cliente.' });
  }

  try {
    const { rows } = await pool.query(`
      SELECT
        id_cliente,
        nome,
        email,
        telefone,
        FK_CAMPUS_id_campus AS fk_campus_id_campus
      FROM CLIENTE
      WHERE id_cliente = $1
      LIMIT 1
    `, [customerId]);

    if (!rows.length) {
      return response.status(404).json({ erro: 'Cliente não encontrado.' });
    }

    response.json({ cliente: rows[0] });
  } catch (error) {
    console.error('Customer profile loading failed:', error);
    response.status(500).json({ erro: 'Não foi possível carregar o perfil.' });
  }
});

// Atualização do perfil do cliente autenticado
router.patch('/cliente/perfil', async (request, response) => {
  const customerId = request.auth?.customerId;
  const { nome, email, telefone } = request.body ?? {};

  if (!Number.isInteger(customerId)) {
    return response.status(401).json({ erro: 'Faça login como cliente.' });
  }

  const nomeNormalizado = typeof nome === 'string' ? nome.trim() : '';
  const emailNormalizado = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const telefoneNormalizado = typeof telefone === 'string' ? telefone.trim() : '';

  if (
    !nomeNormalizado || nomeNormalizado.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado) ||
    emailNormalizado.length > 150 ||
    !telefoneNormalizado || telefoneNormalizado.length > 20
  ) {
    return response.status(400).json({ erro: 'Confira nome, e-mail e telefone.' });
  }

  try {
    const existente = await pool.query(`
      SELECT id_cliente
      FROM CLIENTE
      WHERE LOWER(email) = $1 AND id_cliente <> $2
      LIMIT 1
    `, [emailNormalizado, customerId]);

    if (existente.rows.length) {
      return response.status(409).json({ erro: 'Este e-mail já está sendo usado.' });
    }

    const { rows } = await pool.query(`
      UPDATE CLIENTE
      SET nome = $1, email = $2, telefone = $3
      WHERE id_cliente = $4
      RETURNING
        id_cliente,
        nome,
        email,
        telefone,
        FK_CAMPUS_id_campus AS fk_campus_id_campus
    `, [nomeNormalizado, emailNormalizado, telefoneNormalizado, customerId]);

    if (!rows.length) {
      return response.status(404).json({ erro: 'Cliente não encontrado.' });
    }

    response.json({
      mensagem: 'Perfil atualizado com sucesso!',
      cliente: rows[0],
    });
  } catch (error) {
    console.error('Customer profile update failed:', error);
    response.status(500).json({ erro: 'Não foi possível atualizar o perfil.' });
  }
});
// Cadastro de empresa
router.post('/empresas', async (request, response) => {
  const {
    nome,
    localizacao_campus,
    cnpj,
    horario_funcionamento,
    fk_campus_id_campus,
    email_comercial,
    telefone,
    nome_responsavel,
    cpf_responsavel,
    senha,
  } = request.body ?? {};

  const nomeNormalizado = typeof nome === 'string' ? nome.trim() : '';
  const emailNormalizado = typeof email_comercial === 'string'
    ? email_comercial.trim().toLowerCase()
    : '';
  const cnpjNormalizado = typeof cnpj === 'string' ? cnpj.trim() : '';
  const campusId = Number(fk_campus_id_campus);

  if (
    !nomeNormalizado || nomeNormalizado.length > 100 ||
    !emailNormalizado || emailNormalizado.length > 150 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado) ||
    !cnpjNormalizado || cnpjNormalizado.length > 20 ||
    typeof telefone !== 'string' || !telefone.trim() || telefone.length > 20 ||
    typeof nome_responsavel !== 'string' || !nome_responsavel.trim() || nome_responsavel.length > 100 ||
    typeof cpf_responsavel !== 'string' || !cpf_responsavel.trim() || cpf_responsavel.length > 20 ||
    typeof senha !== 'string' || senha.length < 8 || senha.length > 72 ||
    !Number.isInteger(campusId) || campusId < 1 ||
    typeof localizacao_campus !== 'string' || !localizacao_campus.trim() ||
    typeof horario_funcionamento !== 'string' || !horario_funcionamento.trim()
  ) {
    response.status(400).json({ erro: 'Confira os dados informados. A senha deve ter pelo menos 8 caracteres.' });
    return;
  }

  try {
    const existente = await pool.query(`
      SELECT id_empresa
      FROM ESTABELECIMENTO
      WHERE LOWER(email_comercial) = $1 OR cnpj = $2
      LIMIT 1
    `, [emailNormalizado, cnpjNormalizado]);

    if (existente.rows.length > 0) {
      response.status(409).json({ erro: 'Já existe uma empresa cadastrada com este e-mail ou CNPJ.' });
      return;
    }

    const senhaHash = await bcrypt.hash(senha, 12);

    const { rows } = await pool.query(`
      INSERT INTO ESTABELECIMENTO (
        nome,
        localizacao_campus,
        cnpj,
        horario_funcionamento,
        FK_CAMPUS_id_campus,
        email_comercial,
        telefone,
        nome_responsavel,
        cpf_responsavel,
        senha
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING
        id_empresa AS "companyId",
        nome AS "companyName",
        email_comercial AS email
    `, [
      nomeNormalizado,
      localizacao_campus.trim(),
      cnpjNormalizado,
      horario_funcionamento.trim(),
      campusId,
      emailNormalizado,
      telefone.trim(),
      nome_responsavel.trim(),
      cpf_responsavel.trim(),
      senhaHash,
    ]);

    response.status(201).json({
      mensagem: 'Empresa cadastrada com sucesso!',
      empresa: rows[0],
    });
  } catch (error) {
    if (error.code === '23503') {
      response.status(400).json({ erro: 'O campus selecionado não existe.' });
      return;
    }

    if (error.code === '23505') {
      response.status(409).json({ erro: 'E-mail ou CNPJ já cadastrado.' });
      return;
    }

    console.error('Company registration failed');
    response.status(500).json({ erro: 'Não foi possível cadastrar a empresa.' });
  }
});

// Login de empresa
router.post('/login-empresa', async (request, response) => {
  const { email, senha } = request.body ?? {};

  if (
    typeof email !== 'string' ||
    typeof senha !== 'string' ||
    !email.trim() ||
    !senha ||
    email.length > 150 ||
    senha.length > 72
  ) {
    response.status(400).json({ erro: 'Informe e-mail e senha válidos.' });
    return;
  }

  try {
    const { rows } = await pool.query(`
      SELECT id_empresa, nome, email_comercial, senha
      FROM ESTABELECIMENTO
      WHERE LOWER(email_comercial) = $1
      LIMIT 1
    `, [email.trim().toLowerCase()]);

    if (rows.length === 0) {
      response.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }

    const empresa = rows[0];
    const senhaValida = senhaJaCriptografada(empresa.senha)
      && await bcrypt.compare(senha, empresa.senha);

    if (!senhaValida) {
      response.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }

    const token = gerarToken({
      companyId: Number(empresa.id_empresa),
      role: 'company',
    });

    const dadosEmpresa = {
      companyId: Number(empresa.id_empresa),
      companyName: empresa.nome,
      email: empresa.email_comercial,
    };

    response.json({
      mensagem: 'Login realizado com sucesso!',
      token,
      empresa: dadosEmpresa,
    });
  } catch {
    console.error('Company login failed');
    response.status(500).json({ erro: 'Não foi possível realizar o login da empresa.' });
  }
});

export default router;
