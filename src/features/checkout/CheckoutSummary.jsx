import { formatBRL } from './checkoutModel.js'

function CheckoutSummary({ cart, discountCents = 0 }) {
  return (
    <aside className="checkout__rail" aria-label="Resumo do pedido">
      <h2 className="checkout__rail-title">Resumo do pedido</h2>
      <div className="checkout__store">
        <span className="checkout__store-mark" aria-hidden="true">P</span>
        <div><span className="checkout__label">Retirada em</span><strong>{cart.companyName || 'Loja do campus'}</strong></div>
      </div>
      <dl className="checkout__totals">
        <div><dt>Itens</dt><dd>{cart.items.reduce((total, item) => total + item.quantity, 0)}</dd></div>
        <div><dt>Subtotal</dt><dd>{formatBRL(cart.totalCents || 0)}</dd></div>{discountCents > 0 && <div><dt>Desconto</dt><dd>- {formatBRL(discountCents)}</dd></div>}<div className="checkout__total"><dt>Total estimado</dt><dd>{formatBRL((cart.totalCents || 0) - discountCents)}</dd></div>
      </dl>
    </aside>
  )
}

export default CheckoutSummary
