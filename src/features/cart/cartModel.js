const isNonEmptyString = (value) =>
  typeof value === 'string' && value.trim().length > 0
const isValidId = (value) =>
  isNonEmptyString(value) || Number.isSafeInteger(value)
export function validateCartItems(items) {
  if (!Array.isArray(items)) {
    return { status: 'invalid', items: [], message: 'Não foi possível carregar os itens do carrinho.' }
  }

  if (items.length === 0) {
    return { status: 'empty', items: [], totalCents: 0, companyName: '' }
  }

  const validItems = items.every((item) =>
    item !== null &&
    typeof item === 'object' &&
    isValidId(item.productId) &&
    isNonEmptyString(item.name) &&
    Number.isSafeInteger(item.unitPriceCents) &&
    item.unitPriceCents >= 0 &&
    Number.isSafeInteger(item.quantity) &&
    item.quantity > 0 &&
    Number.isSafeInteger(item.stockQuantity) &&
    item.stockQuantity >= item.quantity &&
    isValidId(item.companyId) &&
    isNonEmptyString(item.companyName),
  )

  if (!validItems) {
    return { status: 'invalid', items: [], message: 'Há dados inválidos ou falta o nome da empresa em algum item. Atualize os itens para continuar.' }
  }

  const companyIds = new Set(items.map((item) => normalizeId(item.companyId)))
  if (companyIds.size !== 1) {
    return {
      status: 'mixed-companies',
      items: [],
      message: 'O carrinho contém produtos de empresas diferentes. Separe os itens por empresa para visualizar o total.',
    }
  }

  const totalCents = items.reduce(
    (total, item) => total + item.unitPriceCents * item.quantity,
    0,
  )

  if (!Number.isSafeInteger(totalCents)) {
    return { status: 'invalid', items: [], message: 'O total do carrinho excede o valor permitido.' }
  }

  const companyName = items[0].companyName.trim()

  return { status: 'ready', items, totalCents, companyName }
}

export function normalizeId(value) {
  if (typeof value === 'string') return value.trim()
  return Number.isSafeInteger(value) ? String(value) : ''
}

export function formatBRL(cents) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100)
}
