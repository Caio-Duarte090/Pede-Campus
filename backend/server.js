const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
app.use(express.json());
app.use(cors());

// Rota de saúde para testar se o servidor subiu
app.get('/', (req, res) => {
  res.json({ status: 'API PedeCampus rodando com PostgreSQL' });
});

// Listar campi (útil para preencher um select no front-end ou testar)
app.get('/api/campi', async (req, res) => {
  try {
    const resultado = await pool.query(
      'SELECT * FROM CAMPUS ORDER BY id_campus',
    );
    return res.json(resultado.rows);
  } catch (erro) {
    console.error('Erro ao buscar campi:', erro);
    return res.status(500).json({ erro: 'Erro ao buscar campi.' });
  }
});

// Cadastro de cliente (tela de cadastro de usuário)
app.post('/api/clientes', async (req, res) => {
  try {
    const { nome, email, telefone, senha, fk_campus_id_campus } = req.body;

    const query = `
      INSERT INTO CLIENTE (nome, email, telefone, senha, FK_CAMPUS_id_campus)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id_cliente, nome, email, telefone, FK_CAMPUS_id_campus
    `;

    const valores = [nome, email, telefone, senha, fk_campus_id_campus || 1];
    const resultado = await pool.query(query, valores);

    return res.status(201).json({
      mensagem: 'Cliente cadastrado com sucesso!',
      cliente: resultado.rows[0],
    });
  } catch (erro) {
    console.error('Erro ao cadastrar cliente:', erro);
    return res.status(500).json({ erro: 'Erro ao cadastrar cliente.' });
  }
});

// Login de cliente
app.post('/api/login', async (req, res) => {
  try {
    const { email, senha } = req.body;

    const resultado = await pool.query(
      'SELECT id_cliente, nome, email, senha FROM CLIENTE WHERE email = $1',
      [email],
    );

    if (resultado.rows.length === 0) {
      return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
    }

    const cliente = resultado.rows[0];

    if (cliente.senha !== senha) {
      return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
    }

    return res.json({
      mensagem: 'Login realizado com sucesso!',
      cliente: {
        id_cliente: cliente.id_cliente,
        nome: cliente.nome,
        email: cliente.email,
      },
    });
  } catch (erro) {
    console.error('Erro no login:', erro);
    return res.status(500).json({ erro: 'Erro interno no servidor.' });
  }
});

// Cadastro de estabelecimento (tela de cadastro de empresa)
app.post('/api/estabelecimentos', async (req, res) => {
  try {
    const {
      nome,
      localizacao_campus,
      cnpj,
      horario_funcionamento,
      fk_campus_id_campus,
    } = req.body;

    const query = `
      INSERT INTO ESTABELECIMENTO (
        nome,
        localizacao_campus,
        cnpj,
        horario_funcionamento,
        FK_CAMPUS_id_campus
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;

    const valores = [
      nome,
      localizacao_campus,
      cnpj,
      horario_funcionamento,
      fk_campus_id_campus || 1,
    ];

    const resultado = await pool.query(query, valores);

    return res.status(201).json({
      mensagem: 'Estabelecimento cadastrado com sucesso!',
      estabelecimento: resultado.rows[0],
    });
  } catch (erro) {
    console.error('Erro ao cadastrar estabelecimento:', erro);
    return res.status(500).json({ erro: 'Erro ao cadastrar estabelecimento.' });
  }
});

const PORTA = 3000;
app.listen(PORTA, () => {
  console.log(`Servidor rodando em http://localhost:${PORTA}`);
});
