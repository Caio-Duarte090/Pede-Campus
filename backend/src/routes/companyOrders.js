
import { Router } from 'express';
import {
  CompanyOrderError,
  getCompanyDashboardStats,
  listCompanyNotifications,
  listCompanyOrderHistory,
  listCompanyOrders,
  markCompanyNotificationRead,
  normalizeCompanyIdentity,
  normalizeCompanyResourceId,
  rejectCompanyOrder,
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

  console.error(`${operation} failed`, error);

  response.status(500).json({
    error: 'Unable to process company order request',
  });
}

// ======================================================
// INDICADORES DO DASHBOARD
// GET /api/empresa/dashboard
// ======================================================

router.get('/dashboard', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  try {
    const stats = await getCompanyDashboardStats({ companyId });
    return response.status(200).json(stats);
  } catch (error) {
    sendServiceError(error, response, 'Company dashboard stats');
  }
});

// ======================================================
// LISTAGEM DE PEDIDOS
// ======================================================

router.get('/pedidos', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  try {
    return response.status(200).json(
      await listCompanyOrders({
        companyId,
        query: request.query,
      })
    );
  } catch (error) {
    sendServiceError(error, response, 'Company order listing');
  }
});

// ======================================================
// HISTÓRICO DE PEDIDOS
// ======================================================

router.get('/pedidos/historico', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  try {
    return response.status(200).json(
      await listCompanyOrderHistory({
        companyId,
        query: request.query,
      })
    );
  } catch (error) {
    sendServiceError(error, response, 'Company order history');
  }
});

// ======================================================
// ATUALIZAÇÃO DO STATUS DO PEDIDO
// ======================================================

router.patch('/pedidos/:id/status', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  const orderId = normalizeCompanyResourceId(request.params.id);

  if (!orderId) {
    return response.status(400).json({ error: 'Invalid request' });
  }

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

// ======================================================
// RECUSA E ESTORNO DO PEDIDO
// ======================================================

router.post('/pedidos/:id/recusar', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  const orderId = normalizeCompanyResourceId(request.params.id);

  if (!orderId) {
    return response.status(400).json({ error: 'Invalid request' });
  }

  try {
    const result = await rejectCompanyOrder({
      companyId,
      orderId,
      actorId: companyId,
    });

    if (result.paymentId) {
      const base = (
        process.env.ASAAS_BASE_URL ||
        'https://api-sandbox.asaas.com/v3'
      ).replace(/\/$/, '');

      const refund = await fetch(
        `${base}/payments/${encodeURIComponent(result.paymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            access_token: process.env.ASAAS_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
          signal: AbortSignal.timeout(30000),
        }
      );

      if (!refund.ok) {
        return response.status(202).json({
          ...result,
          refundStatus: 'pending_manual_action',
          message:
            'Pedido recusado e estoque devolvido; o estorno precisa ser conferido no Asaas.',
        });
      }

      const client = await (
        await import('../db/pool.js')
      ).pool.connect();

      try {
        await client.query(
          `UPDATE PAGAMENTO
           SET status_pagamento = 'estornado'
           WHERE FK_PEDIDO_id_pedido = $1`,
          [orderId]
        );
      } finally {
        client.release();
      }
    }

    return response.status(200).json({
      ...result,
      refundStatus: result.paymentId
        ? 'requested'
        : 'not_applicable',
    });
  } catch (error) {
    sendServiceError(error, response, 'Company order rejection');
  }
});

// ======================================================
// NOTIFICAÇÕES
// ======================================================

router.get('/notificacoes', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  try {
    return response.status(200).json(
      await listCompanyNotifications({
        companyId,
        query: request.query,
      })
    );
  } catch (error) {
    sendServiceError(error, response, 'Company notification listing');
  }
});

// ======================================================
// MARCAR NOTIFICAÇÃO COMO LIDA
// ======================================================

router.patch('/notificacoes/:id/lida', async (request, response) => {
  const companyId = requireCompany(request, response);
  if (!companyId) return;

  const notificationId = normalizeCompanyResourceId(request.params.id);

  if (!notificationId) {
    return response.status(400).json({ error: 'Invalid request' });
  }

  try {
    return response.status(200).json(
      await markCompanyNotificationRead({
        companyId,
        notificationId,
      })
    );
  } catch (error) {
    sendServiceError(error, response, 'Company notification read update');
  }
});

export default router;
