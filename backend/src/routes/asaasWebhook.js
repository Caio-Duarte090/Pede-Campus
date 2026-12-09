import { Router } from 'express';
import { pool } from '../db/pool.js';
import { reconcileAsaasOrderPayment, validWebhookToken, AsaasError } from '../services/asaasService.js';

const router = Router();
const paymentEvents = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_RECEIVED_IN_CASH',
  'PAYMENT_OVERDUE', 'PAYMENT_DELETED', 'PAYMENT_REFUNDED', 'PAYMENT_REFUND_IN_PROGRESS',
  'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE', 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL']);

router.post('/', async (request, response) => {
  if (!validWebhookToken(request.headers['asaas-access-token'])) return response.status(401).json({ error: 'Unauthorized' });
  const paymentId = request.body?.payment?.id;
  if (!paymentEvents.has(request.body?.event) || typeof paymentId !== 'string' ||
      !/^pay_[A-Za-z0-9_-]{1,75}$/.test(paymentId)) return response.json({ received: true });
  const reference = request.body?.payment?.externalReference;
  const referenceForLookup = typeof reference === 'string' && /^pedecampus-pedido-\d+-[a-f\d]{24}$/.test(reference) ? reference : null;
  try {
    const found = await pool.query(
      `SELECT FK_PEDIDO_id_pedido AS "orderId" FROM PAGAMENTO
        WHERE asaas_payment_id = $1 OR (asaas_payment_id IS NULL AND asaas_external_reference = $2)`,
      [paymentId, referenceForLookup],
    );
    if (found.rowCount) await reconcileAsaasOrderPayment({ orderId: found.rows[0].orderId, paymentId });
    return response.json({ received: true });
  } catch (error) {
    if (error instanceof AsaasError && [404, 409].includes(error.status)) return response.json({ received: true });
    console.error('Asaas webhook processing failed');
    return response.status(500).json({ error: 'Webhook processing failed' });
  }
});

export default router;
