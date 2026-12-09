import { Router } from 'express';
import {
  connectedMercadoPagoSeller, finishSellerAuthorization, marketplaceConfig,
  MercadoPagoConnectionError, startSellerAuthorization,
} from '../services/mercadoPagoMarketplace.js';

const router = Router();
const cookieName = '__Host-pedecampus-mp-oauth';
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };
const profileRoute = '#/empresa/perfil';

function companyId(request, response) {
  if (request.auth?.role === 'company' && Number.isInteger(request.auth.companyId)) return request.auth.companyId;
  response.status(401).json({ error: 'Entre na conta da empresa.' });
  return null;
}

router.get('/', async (request, response) => {
  const id = companyId(request, response);
  if (!id) return;
  response.set('Cache-Control', 'no-store');
  try {
    response.json({ available: Boolean(marketplaceConfig()), connected: await connectedMercadoPagoSeller(id) });
  } catch {
    response.status(500).json({ error: 'Não foi possível verificar o vínculo com o Mercado Pago.' });
  }
});

router.post('/conectar', async (request, response) => {
  const id = companyId(request, response);
  if (!id) return;
  response.set('Cache-Control', 'no-store');
  try {
    const authorization = await startSellerAuthorization(id);
    response.cookie(cookieName, authorization.cookie, { ...cookieOptions, maxAge: 600_000 });
    response.json({ authorizationUrl: authorization.url });
  } catch (error) {
    if (error instanceof MercadoPagoConnectionError) return response.status(error.status).json({ error: error.message });
    response.status(500).json({ error: 'Não foi possível iniciar a conexão com o Mercado Pago.' });
  }
});

router.get('/retorno', async (request, response) => {
  response.set('Cache-Control', 'no-store');
  response.set('Referrer-Policy', 'no-referrer');
  const cookie = request.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  response.clearCookie(cookieName, cookieOptions);
  try {
    const { state, code } = request.query;
    await finishSellerAuthorization({ state, code, cookie });
    response.redirect(303, '/?mp_connection=connected' + profileRoute);
  } catch (error) {
    const outcome = error instanceof MercadoPagoConnectionError && error.status === 409 ? 'conflict' : 'failed';
    response.redirect(303, '/?mp_connection=' + outcome + profileRoute);
  }
});

export default router;
