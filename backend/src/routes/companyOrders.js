import { Router } from 'express';
import {
  CompanyOrderError,
  listCompanyNotifications,
  listCompanyOrderHistory,
  listCompanyOrders,
  markCompanyNotificationRead,
  normalizeCompanyIdentity,
  normalizeCompanyResourceId,
  updateCompanyOrderPreparation,
} from '../services/companyOrderService.js';

const router = Router();

function requireCompany(request, response) {
  const companyId = normalizeCompanyIdentity(request);
  if (!companyId) {
    response.status(401).json({ error: 'Authentication required' });
    return null;
  }
  return companyId;
}

function sendServiceError(error, response, operation) {
  if (error instanceof CompanyOrderError) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  console.error(`${operation} failed`);
  response.status(500).json({ error: 'Unable to process company order request' });
}

router.get('/pedidos', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;
  try {
    return response.status(200).json(await listCompanyOrders({ companyId, query: request.query }));
  } catch (error) {
    sendServiceError(error, response, 'Company order listing');
  }
});

router.get('/pedidos/historico', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;
  try {
    return response.status(200).json(await listCompanyOrderHistory({ companyId, query: request.query }));
  } catch (error) {
    sendServiceError(error, response, 'Company order history');
  }
});

router.patch('/pedidos/:id/status', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;
  const orderId = normalizeCompanyResourceId(request.params.id);
  if (!orderId) return response.status(400).json({ error: 'Invalid request' });
  try {
    const result = await updateCompanyOrderPreparation({
      companyId,
      orderId,
      nextStatus: request.body?.status,
      actorId: companyId,
    });
    return response.status(200).json(result);
  } catch (error) {
    sendServiceError(error, response, 'Company order status update');
  }
});

router.get('/notificacoes', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;
  try {
    return response.status(200).json(await listCompanyNotifications({ companyId, query: request.query }));
  } catch (error) {
    sendServiceError(error, response, 'Company notification listing');
  }
});

router.patch('/notificacoes/:id/lida', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;
  const notificationId = normalizeCompanyResourceId(request.params.id);
  if (!notificationId) return response.status(400).json({ error: 'Invalid request' });
  try {
    return response.status(200).json(await markCompanyNotificationRead({ companyId, notificationId }));
  } catch (error) {
    sendServiceError(error, response, 'Company notification read update');
  }
});

export default router;
