const express = require('express');
const cors = require('cors');
require('dotenv').config();

// Vamos importar as rotas depois, mas deixamos o espaço
const pedidosRoutes = require('./routes/pedidos');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api', pedidosRoutes);

app.get('/', (req, res) => {
  res.send('API do PedeCampus rodando!');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});