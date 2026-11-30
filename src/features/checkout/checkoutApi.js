async function requestJson(url, options) {
  const response = await fetch(url, options)
  let body
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok) {
    const error = new Error('Checkout request failed')
    error.status = response.status
    throw error
  }
  return body
}

export function createOrder(payload) {
  return requestJson('/api/pedidos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function cancelOrder(orderId) {
  return requestJson(`/api/pedidos/${encodeURIComponent(orderId)}/cancelamento`, { method: 'POST' })
}
