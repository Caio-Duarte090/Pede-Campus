async function request(path, options = {}) {
  const token = sessionStorage.getItem('pedeCampusToken')
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...options.headers,
    },
  })
  const body = await response.json().catch(() => null)
  if (!response.ok || body === null) {
    const error = new Error(response.status === 401
      ? 'Entre com sua conta de cliente para continuar.'
      : body?.error || 'Não foi possível carregar os dados.')
    error.status = response.status
    throw error
  }
  return body
}

export function getCustomerOrders({ limit, offset = 0, signal }) {
  const query = new URLSearchParams({ limit, offset })
  return request('/api/pedidos?' + query, { signal })
}

export function getLoyalty(signal) {
  return request('/api/fidelidade', { signal })
}

export function redeemLoyalty(companyId, idempotencyKey) {
  return request('/api/fidelidade/resgates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyId, idempotencyKey }),
  })
}

export function getCustomerProfile(signal) { return request('/api/clientes/perfil', { signal }) }
export function updateCustomerProfile(profile) {
  return request('/api/clientes/perfil', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) })
}
