import { Router } from 'express';
import { providerConfig } from '../services/mercadoPagoService.js';
import { AsaasError, createAsaasCheckout, getExistingAsaasCheckout, isAsaasSandboxEnabled } from '../services/asaasService.js';

import { minimumAsaasPixCents } from '../services/asaasPixPolicy.js';

const router = Router();

router.get('/config', (_request, response, next) => {
  if (providerConfig().provider !== 'asaas') return next();
  response.set('Cache-Control', 'no-store');
  return response.json({ provider: 'asaas', enabled: isAsaasSandboxEnabled(), testMode: true, minimumPixCents: minimumAsaasPixCents });
});

function requireAsaasOrder(request, response, next) {
  const customerId = request.auth?.customerId;
  if (!Number.isInteger(customerId) || customerId <= 0) return response.status(401).json({ error: 'Entre na sua conta para continuar.' });
  if (providerConfig().provider !== 'asaas') return response.status(409).json({ error: 'O Asaas está indisponível neste checkout.' });
  const orderId = Number(request.params.orderId);
  if (!/^[1-9]\d*$/.test(request.params.orderId) || orderId > 2147483647) {
    return response.status(400).json({ error: 'Pedido inválido.' });
  }
  response.locals.asaasOrder = { customerId, orderId };
  response.set('Cache-Control', 'no-store');
  return next();
}

function respondAsaasError(error, response) {
  if (error instanceof AsaasError) return response.status(error.status).json({ error: error.message });
  console.error('Asaas payment integration failed', error.code || error.name);
  return response.status(502).json({ error: 'Não foi possível consultar os dados do pagamento.' });
}

router.get('/pedidos/:orderId/asaas', requireAsaasOrder, async (_request, response) => {
  try {
    return response.json(await getExistingAsaasCheckout(response.locals.asaasOrder));
  } catch (error) {
    return respondAsaasError(error, response);
  }
});

router.post('/pedidos/:orderId/asaas', requireAsaasOrder, async (request, response) => {
  const { paymentMethod: method, cpfCnpj } = request.body || {};
  try {
    return response.json(await createAsaasCheckout({ ...response.locals.asaasOrder, method, cpfCnpj }));
  } catch (error) {
    return respondAsaasError(error, response);
  }
});

export default router;
