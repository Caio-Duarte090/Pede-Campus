
import { calculateDiscountCents, formatBRL } from './checkoutModel.js'

function CheckoutSummary({ cart, selectedPromotion }) {
  const discountCents = selectedPromotion
    ? calculateDiscountCents(cart.totalCents || 0, selectedPromotion.discount)
    : 0

  const finalTotalCents = Math.max(0, (cart.totalCents || 0) - discountCents)

  return (
    <aside className="checkout__rail" aria-label="Resumo do pedido">
      <h2 className="checkout__rail-title">Resumo do pedido</h2>

      <div className="checkout__store">
        <span className="checkout__store-mark" aria-hidden="true">P</span>
        <div>
          <span className="checkout__label">Retirada em</span>
          <strong>{cart.companyName || 'Loja do campus'}</strong>
        </div>
      </div>

      <dl className="checkout__totals">
        <div>
          <dt>Itens</dt>
          <dd>{cart.items.reduce((total, item) => total + item.quantity, 0)}</dd>
        </div>

        <div>
          <dt>Subtotal</dt>
          <dd>{formatBRL(cart.totalCents || 0)}</dd>
        </div>

        {selectedPromotion && (
          <div className="checkout__discount">
            <dt>
              Desconto ({selectedPromotion.discount}%)
              <small>{selectedPromotion.title}</small>
            </dt>
            <dd>- {formatBRL(discountCents)}</dd>
          </div>
        )}

        <div className="checkout__total">
          <dt>Total estimado</dt>
          <dd>{formatBRL(finalTotalCents)}</dd>
        </div>
      </dl>
    </aside>
  )
}

export default CheckoutSummary
