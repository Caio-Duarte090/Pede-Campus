import { formatBRL, normalizeId, validateCartItems } from '../cart/cartModel.js'

export { formatBRL }

export function reviewCart(items) {
  const cart = validateCartItems(items)
  if (cart.status !== 'ready') return { ...cart, canSubmit: false }

  const companyId = normalizeId(cart.items[0].companyId)
  const validCompanyId = /^[1-9]\d*$/.test(companyId) && Number.isSafeInteger(Number(companyId))
  const validQuantities = cart.items.every((item) => Number.isSafeInteger(item.quantity) && item.quantity > 0)
  if (!validCompanyId || !validQuantities) {
    return { status: 'invalid', items: [], canSubmit: false, message: 'Revise os dados do carrinho antes de enviar o pedido.' }
  }

  return { ...cart, companyId, canSubmit: true }
}

export function makeOrderPayload(cart, idempotencyKey) {
  return {
    companyId: Number(cart.companyId),
    items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })),
    idempotencyKey,
  }
}

export function orderErrorMessage(error) {
  if (error?.status === 401) return 'Entre na sua conta para enviar o pedido. Seu carrinho foi preservado.'
  if (error?.status === 422 && error.message) return error.message
  if (error?.status === 400) return 'Não foi possível validar os dados do pedido. Revise o carrinho e tente novamente.'
  if (error?.status === 404) return 'A loja ou um dos produtos não está mais disponível. Revise seu carrinho.'
  if (error?.status === 409) return 'O estoque ou os dados do pedido mudaram. Revise o carrinho antes de tentar novamente.'
  return 'Não foi possível enviar o pedido agora. Tente novamente.'
}
