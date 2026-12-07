import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import CartLineItem from './CartLineItem.jsx'
import { formatBRL, validateCartItems } from './cartModel.js'
import './cart.css'

function CartSidebar({ isOpen, items, onClose, onIncrement, onDecrement, onCheckout }) {
  const closeButtonRef = useRef(null)
  const previousFocusRef = useRef(null)
  const cart = validateCartItems(items)

  useEffect(() => {
    if (!isOpen) return undefined

    previousFocusRef.current = document.activeElement
    closeButtonRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
        return
      }

      if (event.key !== 'Tab') return
      const dialog = document.getElementById('cart-sidebar-dialog')
      const focusable = dialog?.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      if (!focusable?.length) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus?.()
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const content = (
    <div className="cart-sidebar__overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose?.()
    }}>
      <section
        id="cart-sidebar-dialog"
        className="cart-sidebar"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-sidebar-title"
        aria-describedby={cart.status === 'invalid' || cart.status === 'mixed-companies' ? 'cart-sidebar-error' : undefined}
      >
        <header className="cart-sidebar__header">
          <div>
            <p className="cart-sidebar__eyebrow">Seu pedido</p>
            <h2 id="cart-sidebar-title" className="cart-sidebar__title">Carrinho</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="cart-sidebar__close"
            aria-label="Fechar carrinho"
            onClick={() => onClose?.()}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {cart.status === 'empty' ? (
          <div className="cart-sidebar__empty" role="status">
            <span className="cart-sidebar__empty-icon" aria-hidden="true">＋</span>
            <h3>Seu carrinho está vazio</h3>
            <p>Adicione produtos para ver seu pedido aqui.</p>
          </div>
        ) : cart.status === 'invalid' || cart.status === 'mixed-companies' ? (
          <p id="cart-sidebar-error" className="cart-sidebar__error" role="alert">{cart.message}</p>
        ) : (
          <>
            <div className="cart-sidebar__company">
              <span className="cart-sidebar__company-mark" aria-hidden="true">P</span>
              <div>
                <span className="cart-sidebar__caption">Pedido de</span>
                <strong>{cart.companyName}</strong>
              </div>
            </div>

            <ul className="cart-sidebar__items" aria-label="Itens do carrinho">
              {cart.items.map((item, index) => (
                <CartLineItem key={`${item.productId}-${index}`} item={item} onIncrement={onIncrement} onDecrement={onDecrement} />
              ))}
            </ul>

            <footer className="cart-sidebar__footer">
              <div className="cart-sidebar__summary-row">
                <span>Subtotal</span>
                <strong>{formatBRL(cart.totalCents)}</strong>
              </div>
              <div className="cart-sidebar__summary-row">
                <span>Taxa de serviço</span>
                <strong>{formatBRL(0)}</strong>
              </div>
              <div className="cart-sidebar__total-row">
                <span>Total</span>
                <strong>{formatBRL(cart.totalCents)}</strong>
              </div>
              <button type="button" className="cart-sidebar__checkout" onClick={onCheckout}>
                Ir para pagamento
                <span aria-hidden="true">›</span>
              </button>
            </footer>
          </>
        )}
      </section>
    </div>
  )

  return createPortal(content, document.body)
}

export default CartSidebar
