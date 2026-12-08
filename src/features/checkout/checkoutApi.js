
async function requestJson(url, options = {}) {
  const token = sessionStorage.getItem('pedeCampusToken')

  const headers = {
    ...(options.headers || {}),
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(url, {
    ...options,
    headers,
  })

  let body

  try {
    body = await response.json()
  } catch {
    body = null
  }

  if (!response.ok) {
    const error = new Error(
      body?.error ||
      body?.erro ||
      body?.mensagem ||
      'Não foi possível processar o pedido.'
    )

    error.status = response.status
    throw error
  }

  return body
}

export function createOrder(payload) {
  return requestJson('/api/pedidos', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
}

export function cancelOrder(orderId) {
  return requestJson(
    `/api/pedidos/${encodeURIComponent(orderId)}/cancelamento`,
    {
      method: 'POST',
    }
  )
}

export function createAsaasPayment(orderId, paymentMethod, cpfCnpj) {
  return requestJson(`/api/pagamentos/pedidos/${encodeURIComponent(orderId)}/asaas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paymentMethod, cpfCnpj }),
  })
}

export function getOrder(orderId) {
  return requestJson(`/api/pedidos/${encodeURIComponent(orderId)}`);
}
