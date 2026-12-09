import { Router } from 'express';
import { connectedMercadoPagoSeller, marketplaceRequested, MercadoPagoConnectionError } from '../services/mercadoPagoMarketplace.js';
import {
  createPreference, confirmPayment, providerConfig, signedPaymentId, MercadoPagoError,
} from '../services/mercadoPagoService.js';

const router = Router();
const MAX_INT = 2147483647;
export const webhook = Router();

function routeError(response, error) {
  if (error instanceof MercadoPagoError || error instanceof MercadoPagoConnectionError) {
    return response.status(error.status).json({ error: error.message });
  }
  console.error('Mercado Pago operation failed', error.code || error.name);
  return response.status(500).json({ error: 'Não foi possível processar o pagamento.' });
}

function withCustomerOrder(operation) {
  return async (request, response) => {
    const customerId = request.auth?.customerId;
    const orderId = Number(request.params.id);
    if (!Number.isInteger(customerId) || customerId <= 0) {
      return response.status(401).json({ error: 'Entre na sua conta para continuar.' });
    }
    if (!Number.isInteger(orderId) || orderId < 1 || orderId > MAX_INT) {
      return response.status(400).json({ error: 'Pedido inválido.' });
    }
    try {
      return response.json(await operation({ customerId, orderId, request }));
    } catch (error) {
      return routeError(response, error);
    }
  };
}

router.get('/config', async (request, response) => {
  response.set('Cache-Control', 'no-store');
  try {
    const config = providerConfig();
    if (config.provider === 'mercado_pago') config.testMode = !marketplaceRequested();
    if (marketplaceRequested()) config.enabled = await connectedMercadoPagoSeller(Number(request.query.companyId));
    response.json(config);
  } catch (error) {
    routeError(response, error);
  }
});

router.post('/pedidos/:id/mercado-pago', withCustomerOrder(createPreference));
router.post('/pedidos/:id/mercado-pago/sincronizar', withCustomerOrder(
  ({ customerId, orderId, request }) => confirmPayment(request.body?.paymentId, orderId, customerId),
));

webhook.post('/', async (request, response) => {
  const paymentId = signedPaymentId(request);
  if (!paymentId) return response.status(401).json({ error: 'Notificação não autorizada.' });
  const type = request.body?.type;
  if (type && type !== 'payment') return response.json({ received: true });
  try {
    await confirmPayment(paymentId, undefined, undefined, request.body?.user_id);
    return response.json({ received: true });
  } catch (error) {
    if ((error instanceof MercadoPagoError || error instanceof MercadoPagoConnectionError) && [400, 404, 409].includes(error.status)) {
      return response.json({ received: true });
    }
    return routeError(response, error);
  }
});

export default router;
