import { Router } from 'express';
import { providerConfig } from '../services/mercadoPagoService.js';
import { AsaasError, createAsaasCheckout, isAsaasSandboxEnabled } from '../services/asaasService.js';

const router = Router();

router.get('/config', (_request, response, next) => {
  if (providerConfig().provider !== 'asaas') return next();
  response.set('Cache-Control', 'no-store');
  return response.json({ provider: 'asaas', enabled: isAsaasSandboxEnabled(), testMode: true });
});

router.post('/pedidos/:orderId/asaas', async (request, response) => {
  const customerId = request.auth?.customerId;
  if (!Number.isInteger(customerId) || customerId <= 0) return response.status(401).json({ error: 'Entre na sua conta para continuar.' });
  if (providerConfig().provider !== 'asaas') return response.status(409).json({ error: 'O Asaas está indisponível neste checkout.' });
  const orderId = Number(request.params.orderId);
  if (!/^[1-9]\d*$/.test(request.params.orderId) || orderId > 2147483647) {
    return response.status(400).json({ error: 'Pedido inválido.' });
  }
  const { paymentMethod: method, cpfCnpj } = request.body || {};
  response.set('Cache-Control', 'no-store');
  try {
    return response.json(await createAsaasCheckout({ customerId, orderId, method, cpfCnpj }));
  } catch (error) {
    if (error instanceof AsaasError) return response.status(error.status).json({ error: error.message });
    console.error('Asaas payment integration failed', error.code || error.name);
    return response.status(502).json({ error: 'Não foi possível iniciar o pagamento.' });
  }
});

export default router;
