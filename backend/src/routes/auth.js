
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db/pool.js';

const router = Router();

const senhaJaCriptografada = senha =>
  /^\$2[aby]\$\d{2}\$/.test(senha);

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

router.post('/clientes', async (request, response) => {
  const { nome, email, telefone, senha, fk_campus_id_campus } =
    request.body ?? {};

  const nomeNormalizado = typeof nome === 'string' ? nome.trim() : '';
  const emailNormalizado = typeof email === 'string'
    ? email.trim().toLowerCase()
    : '';
  const telefoneNormalizado = typeof telefone === 'string'
    ? telefone.trim()
    : '';
  const campusId = Number(fk_campus_id_campus);

  if (
    !nomeNormalizado ||
    nomeNormalizado.length > 100 ||
    !emailNormalizado ||
    emailNormalizado.length > 150 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado) ||
    !telefoneNormalizado ||
    telefoneNormalizado.length > 20 ||
    typeof senha !== 'string' ||
    senha.length < 8 ||
    senha.length > 72 ||
    !Number.isInteger(campusId) ||
    campusId < 1
  ) {
    response.status(400).json({
      erro: 'Confira os dados informados. A senha deve ter pelo menos 8 caracteres.',
    });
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
    `, [
      nomeNormalizado,
      senhaHash,
      emailNormalizado,
      telefoneNormalizado,
      campusId,
    ]);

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

    response.json({
      mensagem: 'Login realizado com sucesso!',
      cliente,
    });
  } catch {
    console.error('Customer login failed');
    response.status(500).json({ erro: 'Não foi possível realizar o login.' });
  }
});

export default router;
