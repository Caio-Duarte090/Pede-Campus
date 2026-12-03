
async function requestJson(url, options = {}) {
  let response;

  const token = sessionStorage.getItem('pedeCampusToken');

  const headers = {
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause;

    const error = new Error('Não foi possível conectar ao servidor.');
    error.cause = cause;
    throw error;
  }

  let body;

  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const error = new Error(
      body?.error || 'Não foi possível carregar os dados da empresa.'
    );

    error.status = response.status;
    throw error;
  }

  return body;
}

function getCollection(body, keys) {
  if (Array.isArray(body)) return body;

  for (const key of keys) {
    if (Array.isArray(body?.[key])) return body[key];
  }

  return [];
}

function withPagination(path, { limit, offset, signal } = {}) {
  const params = new URLSearchParams();

  if (limit !== undefined) params.set('limit', String(limit));
  if (offset !== undefined) params.set('offset', String(offset));

  const query = params.toString();

  return requestJson(
    query ? `${path}?${query}` : path,
    { signal }
  );
}

export async function getCompanyOrders(options = {}) {
  const body = await withPagination('/api/empresa/pedidos', options);

  return getCollection(body, ['orders', 'pedidos', 'items']);
}

export async function getCompanyNotifications(options = {}) {
  const body = await withPagination('/api/empresa/notificacoes', options);

  return getCollection(body, ['notifications', 'notificacoes', 'items']);
}

export async function getCompanyOrderHistory(options = {}) {
  const body = await withPagination('/api/empresa/pedidos/historico', options);

  return getCollection(body, [
    'orders',
    'pedidos',
    'history',
    'historico',
    'items',
  ]);
}

export function markCompanyNotificationRead(notificationId) {
  return requestJson(
    `/api/empresa/notificacoes/${encodeURIComponent(notificationId)}/lida`,
    { method: 'PATCH' }
  );
}

export function updateCompanyOrderStatus(orderId, status) {
  return requestJson(
    `/api/empresa/pedidos/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }
  );
}
