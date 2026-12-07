
import { formatBRL, normalizeId, validateCartItems } from '../cart/cartModel.js'

export { formatBRL }

export function reviewCart(items) {
  const cart = validateCartItems(items)
  if (cart.status !== 'ready') return { ...cart, canSubmit: false }

  const companyId = normalizeId(cart.items[0].companyId)
  const validCompanyId = /^[1-9]\d*$/.test(companyId) && Number.isSafeInteger(Number(companyId))
  const validQuantities = cart.items.every((item) => Number.isSafeInteger(item.quantity) && item.quantity > 0)

  if (!validCompanyId || !validQuantities) {
    return {
      status: 'invalid',
      items: [],
      canSubmit: false,
      message: 'Revise os dados do carrinho antes de enviar o pedido.',
    }
  }

  return { ...cart, companyId, canSubmit: true }
}

export function calculateDiscountCents(totalCents, discount) {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) return 0

  const discountBasis = BigInt(Math.round(Number(discount) * 100))
  if (discountBasis <= 0n) return 0

  const total = BigInt(totalCents)
  const discountCents = (total * discountBasis + 5000n) / 10000n

  return Number(discountCents > total ? total : discountCents)
}

export function makeOrderPayload(cart, idempotencyKey, promotionId = null) {
  return {
    companyId: Number(cart.companyId),
    items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })),
    idempotencyKey,
    promotionId,
  }
}

export function orderErrorMessage(error) {
  if (error?.status === 401) return 'Entre na sua conta para enviar o pedido. Seu carrinho foi preservado.'
  if (error?.status === 400) return 'Não foi possível validar os dados do pedido. Revise o carrinho e tente novamente.'
  if (error?.status === 404) return 'A loja ou um dos produtos não está mais disponível. Revise seu carrinho.'
  if (error?.status === 409) return 'O estoque ou a promoção mudou ou não está mais disponível. Revise o carrinho antes de tentar novamente.'
  return 'Não foi possível enviar o pedido agora. Tente novamente.'
}
