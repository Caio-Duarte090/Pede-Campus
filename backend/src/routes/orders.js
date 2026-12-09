
import { Router } from 'express';
import { AsaasError, isAsaasSandboxEnabled, reconcileAsaasOrderPayment, removeOverdueAsaasCharge } from '../services/asaasService.js';
import { providerConfig } from '../services/mercadoPagoService.js';
import { connectedMercadoPagoSeller, marketplaceRequested } from '../services/mercadoPagoMarketplace.js';
import {
  cancelOrder,
  createOrder,
  getOrder,
  normalizeOrderInput,
  OrderError,
  listOrders,
} from '../services/orderService.js';

const router = Router();
const MAX_INT = 2147483647;

function authenticatedCustomerId(request) {
  const id = request.auth?.customerId;

  return Number.isInteger(id) && id > 0 && id <= MAX_INT
    ? id
    : null;
}

// Consultar um pedido específico.
router.get('/:id', async (request, response) => {
  const customerId = authenticatedCustomerId(request);

  if (!customerId) {
    return response.status(401).json({
      error: 'Authentication required',
    });
  }

  if (
    !/^[1-9]\d*$/.test(request.params.id) ||
    Number(request.params.id) > MAX_INT
  ) {
    return response.status(400).json({
      error: 'Invalid request',
    });
  }

  try {
    const orderId = Number(request.params.id);
    let order = await getOrder({ customerId, orderId });
    if (['pix', 'cartao'].includes(order.paymentMethod) &&
        ['pendente', 'vencido', 'aprovado'].includes(order.paymentStatus) &&
        !['cancelado', 'concluido'].includes(order.status)) {
      const checked = await reconcileAsaasOrderPayment({ orderId, customerId }).catch(error => {
        console.warn('Asaas order sync deferred', error.code || error.name);
        return false;
      });
      if (checked) order = await getOrder({ customerId, orderId });
    }
    response.set('Cache-Control', 'no-store');
    return response.status(200).json(order);
  } catch (error) {
    if (error instanceof OrderError) {
      return response.status(error.status).json({
        error: error.message,
      });
    }

    console.error('Order retrieval failed');

    return response.status(500).json({
      error: 'Unable to retrieve order',
    });
  }
});

router.get('/', async (request, response) => {
  const customerId = authenticatedCustomerId(request);
  if (!customerId) return response.status(401).json({ error: 'Authentication required' });
  try {
    const orders = await listOrders({
      customerId,
      limit: Number(request.query.limit ?? 30),
      offset: Number(request.query.offset ?? 0),
    });
    return response.json(orders);
  } catch (error) {
    if (error instanceof OrderError) return response.status(error.status).json({ error: error.message });
    console.error('Customer order listing failed', error.code || error.name);
    return response.status(500).json({ error: 'Não foi possível carregar os pedidos.' });
  }
});

// Criar um pedido.
router.post('/', async (request, response) => {
  const customerId = authenticatedCustomerId(request);

  if (!customerId) {
    return response.status(401).json({
      error: 'Authentication required',
    });
  }

  try {
    const input = normalizeOrderInput(request.body);
    const config = providerConfig();
    if (config.provider === 'mercado_pago' && input.paymentMethod !== 'mercado_pago') {
      return response.status(409).json({ error: 'O pagamento deste checkout é pelo Mercado Pago.' });
    }
    if (input.paymentMethod === 'mercado_pago') {
      if (config.provider !== 'mercado_pago' || !config.enabled ||
          (marketplaceRequested() && !await connectedMercadoPagoSeller(input.companyId))) {
        return response.status(503).json({ error: 'Esta loja ainda precisa configurar o Mercado Pago.' });
      }
    }

    if (config.provider === 'asaas' && !isAsaasSandboxEnabled()) {
      return response.status(503).json({ error: 'O pagamento de teste está indisponível no momento.' });
    }

    const result = await createOrder({
      customerId,
      ...input,
    });

    return response
      .status(result.replay ? 200 : 201)
      .json(result.order);
  } catch (error) {
    if (error instanceof OrderError) {
      return response.status(error.status).json({
        error: error.message,
      });
    }

    console.error('Order creation failed');

    return response.status(500).json({
      error: 'Unable to create order',
    });
  }
});

// Cancelar um pedido.
router.post('/:id/cancelamento', async (request, response) => {
  const customerId = authenticatedCustomerId(request);

  if (!customerId) {
    return response.status(401).json({
      error: 'Authentication required',
    });
  }

  if (
    !/^[1-9]\d*$/.test(request.params.id) ||
    Number(request.params.id) > MAX_INT
  ) {
    return response.status(400).json({
      error: 'Invalid request',
    });
  }

  try {
    const orderId = Number(request.params.id);
    if (isAsaasSandboxEnabled()) await removeOverdueAsaasCharge({ customerId, orderId });
    const result = await cancelOrder({ customerId, orderId });

    return response.status(200).json(result);
  } catch (error) {
    if (error instanceof OrderError) {
      return response.status(error.status).json({
        error: error.message,
      });
    }

    if (error instanceof AsaasError) return response.status(error.status).json({ error: error.message });
    console.error('Order cancellation failed');

    return response.status(500).json({
      error: 'Unable to cancel order',
    });
  }
});

export default router;
