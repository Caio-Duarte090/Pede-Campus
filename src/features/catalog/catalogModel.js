export function normalizeSearch(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()
}

export function normalizeStock(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}

export function isValidProduct(product, requestedCompanyId) {
  return product !== null &&
    typeof product === 'object' &&
    Number.isSafeInteger(product.productId) &&
    typeof product.name === 'string' && product.name.trim().length > 0 &&
    typeof product.description === 'string' &&
    typeof product.category === 'string' &&
    Number.isSafeInteger(product.unitPriceCents) && product.unitPriceCents >= 0 &&
    Number.isSafeInteger(product.companyId) && String(product.companyId) === String(requestedCompanyId) &&
    typeof product.companyName === 'string' && product.companyName.trim().length > 0
}

export function getCategoryLabel(category) {
  const normalized = normalizeSearch(category)
  if (normalized === 'lanche' || normalized === 'lanches') return 'Lanches'
  if (normalized === 'bebida' || normalized === 'bebidas') return 'Bebidas'
  if (normalized === 'combo' || normalized === 'combos') return 'Combos'
  if (normalized === 'refeicao' || normalized === 'refeicoes') return 'Refeições'
  return null
}
