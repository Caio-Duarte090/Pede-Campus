import jwt from 'jsonwebtoken';

export function authenticate(request, response, next) {
  const authorization = request.headers.authorization;

  if (!authorization) {
    request.auth = null;
    return next();
  }

  const [scheme, token] = authorization.split(' ');

  if (scheme !== 'Bearer' || !token) {
    request.auth = null;
    return next();
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    if (payload.role === 'company' && Number.isInteger(payload.companyId)) {
      request.auth = { companyId: payload.companyId, role: 'company' };
    } else if (payload.role === 'customer' && Number.isInteger(payload.customerId)) {
      request.auth = { customerId: payload.customerId, role: 'customer' };
    } else {
      request.auth = null;
    }
  } catch {
    request.auth = null;
  }

  next();
}
