import express from 'express';
import cors from 'cors';

// Note o uso de './routes/...' para caminhos relativos corretos
import produtosRoutes from './routes/produtos.js';
import estoqueRoutes from './routes/estoque.js';
import promocoesRoutes from './routes/promocoes.js';

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/produtos', produtosRoutes);
app.use('/api/estoque', estoqueRoutes);
app.use('/api/promocoes', promocoesRoutes);

export default app;