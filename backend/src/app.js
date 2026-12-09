import express from 'express';
import healthRouter from './routes/health.js';
import productsRouter from './routes/products.js';
import establishmentsRouter from './routes/establishments.js';
import ordersRouter from './routes/orders.js';
import companyOrdersRouter from './routes/companyOrders.js';
import authRouter from './routes/auth.js';
import promotionsRouter from './routes/promotions.js';
import companyProfileRouter from './routes/companyProfile.js';
import customerProfileRouter from './routes/customerProfile.js';
import paymentsRouter from './routes/payments.js';
import asaasWebhookRouter from './routes/asaasWebhook.js';
import mercadoPagoRouter, { webhook as mercadoPagoWebhookRouter } from './routes/mercadoPago.js';
import mercadoPagoCompanyRouter from './routes/mercadoPagoCompany.js';
import { authenticate } from './middleware/authenticate.js';
import cors from 'cors';
import loyaltyRouter, { companyLoyaltyRouter } from './routes/loyalty.js';

const app = express();

app.disable('x-powered-by');
if (!process.env.VERCEL) app.use(cors({ origin: 'http://localhost:5173' }));
app.use(authenticate);
app.use('/api/estabelecimentos/:empresaId/produtos', productsRouter);
app.use(express.json({ limit: '16kb' }));
app.use('/api', authRouter);
app.use('/api/clientes/perfil', customerProfileRouter);
app.use('/api/pagamentos', paymentsRouter);
app.use('/api/pagamentos', mercadoPagoRouter);
app.use('/api/webhooks/asaas', asaasWebhookRouter);
app.use('/api/webhooks/mercado-pago', mercadoPagoWebhookRouter);
app.use('/api/health', healthRouter);
app.use('/api/estabelecimentos/:empresaId/promocoes', promotionsRouter);
app.use('/api/estabelecimentos', establishmentsRouter);
app.use('/api/pedidos', ordersRouter);
app.use('/api/fidelidade', loyaltyRouter);
app.use('/api/empresa', companyOrdersRouter);
app.use('/api/empresa/perfil', companyProfileRouter);
app.use('/api/empresa/mercado-pago', mercadoPagoCompanyRouter);
app.use('/api/empresa/fidelidade', companyLoyaltyRouter);
app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'Rota não encontrada.' });
});
app.use((error, request, response, next) => {
  if (error?.type === 'entity.too.large' && request.productPhotoBody) {
    return response.status(413).json({ error: 'Escolha uma foto de até 2 MB.' });
  }
  if (error?.type === 'encoding.unsupported' && request.productPhotoBody) {
    return response.status(415).json({ error: 'Envie a foto sem compactar a requisição.' });
  }
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    response.status(400).json({ error: 'Invalid request' });
    return;
  }
  next(error);
});

export default app;
