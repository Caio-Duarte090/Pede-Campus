import { Router } from 'express';
import {
  getCompanyLoyalty,
  isPositiveId,
  listLoyaltyStores,
  LoyaltyError,
  redeemLoyalty,
  saveCompanyLoyalty,
} from '../services/loyaltyService.js';

const router = Router();
export const companyLoyaltyRouter = Router();

function authenticatedLoyalty(role, operation) {
  return async (request, response) => {
    const id = request.auth?.[role === 'company' ? 'companyId' : 'customerId'];
    if (!isPositiveId(id)) return response.status(401).json({ error: 'Entre com a conta correspondente.' });
    try {
      return await operation(id, request, response);
    } catch (error) {
      if (error instanceof LoyaltyError) return response.status(error.status).json({ error: error.message });
      console.error('Loyalty request failed', error.code || error.name);
      return response.status(500).json({ error: 'Não foi possível processar a fidelidade.' });
    }
  };
}

router.get('/', authenticatedLoyalty('customer', async (customerId, _request, response) => {
  response.json({ stores: await listLoyaltyStores(customerId) });
}));

router.post('/resgates', authenticatedLoyalty('customer', async (customerId, request, response) => {
  const { companyId, idempotencyKey } = request.body ?? {};
  response.status(201).json(await redeemLoyalty({ customerId, companyId, idempotencyKey }));
}));

companyLoyaltyRouter.get('/', authenticatedLoyalty('company', async (companyId, _request, response) => {
  response.json(await getCompanyLoyalty(companyId));
}));

companyLoyaltyRouter.put('/', authenticatedLoyalty('company', async (companyId, request, response) => {
  response.json(await saveCompanyLoyalty(companyId, request.body));
}));

export default router;
