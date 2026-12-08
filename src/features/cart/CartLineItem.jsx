import { formatBRL } from './cartModel.js'

import { useState } from 'react'

function CartLineItem({ item, onIncrement, onDecrement }) {
  const [notice, setNotice] = useState('')
  const increment = () => {
    const result = onIncrement?.(item.productId)
    setNotice(result === 'limit' ? `Limite de estoque atingido para ${item.name}.` : '')
  }
  const decrement = () => {
    onDecrement?.(item.productId)
    setNotice('')
  }

  return (
    <li className="cart-sidebar__line-item">
      <div className="cart-sidebar__line-description">
        <span className="cart-sidebar__product-name">{item.name}</span>
        <span className="cart-sidebar__unit-price">
          {formatBRL(item.unitPriceCents)} <span aria-hidden="true">·</span> unidade
        </span>
      </div>
      <div className="cart-quantity" aria-label={`Quantidade de ${item.name}`}>
        <button type="button" aria-label={`Diminuir ${item.name}`} onClick={decrement}>−</button>
        <span aria-live="polite">{item.quantity}</span>
        <button type="button" aria-label={`Aumentar ${item.name}`} disabled={item.quantity >= item.stockQuantity} onClick={increment}>+</button>
      </div>
      {notice && <span className="cart-quantity__notice" role="status">{notice}</span>}
    </li>
  )
}

export default CartLineItem
