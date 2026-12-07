
import { Router } from 'express';
import {
  cancelOrder,
  createOrder,
  getCustomerOrderSummary,
  getOrder,
  normalizeOrderInput,
  OrderError,
} from '../services/orderService.js';

const router = Router();
const MAX_INT = 2147483647;

function authenticatedCustomerId(request) {
  const id = request.auth?.customerId;

  return Number.isInteger(id) && id > 0 && id <= MAX_INT
    ? id
    : null;
}

// Consultar o resumo dos pedidos do cliente autenticado.
router.get('/resumo', async (request, response) => {
  const customerId = authenticatedCustomerId(request);

  if (!customerId) {
    return response.status(401).json({
      error: 'Authentication required',
    });
  }

  try {
    const summary = await getCustomerOrderSummary({
      customerId,
    });

    return response.status(200).json(summary);
  } catch (error) {
    console.error('Customer order summary failed:', error);

    return response.status(500).json({
      error: 'Unable to retrieve order summary',
    });
  }
});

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
    const order = await getOrder({
      customerId,
      orderId: Number(request.params.id),
    });

    return response.status(200).json(order);
  } catch (error) {
    if (error instanceof OrderError) {
      return response.status(error.status).json({
        error: error.message,
      });
    }

    console.error('Order retrieval failed:', error);

    return response.status(500).json({
      error: 'Unable to retrieve order',
    });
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

    console.error('Order creation failed:', error);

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
    const result = await cancelOrder({
      customerId,
      orderId: Number(request.params.id),
    });

    return response.status(200).json(result);
  } catch (error) {
    if (error instanceof OrderError) {
      return response.status(error.status).json({
        error: error.message,
      });
    }

    console.error('Order cancellation failed:', error);

    return response.status(500).json({
      error: 'Unable to cancel order',
    });
  }
});

export default router;
