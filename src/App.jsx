import { useState } from 'react'
import './App.css'
import { CartProvider } from './features/cart/CartContext.jsx'
import CartSidebar from './features/cart/CartSidebar.jsx'
import { useCart } from './features/cart/useCart.js'
import Catalog from './features/catalog/Catalog.jsx'
import CheckoutPage from './features/checkout/CheckoutPage.jsx'
import CompanyOrderQueue from './features/company-orders/CompanyOrderQueue.jsx'

const VIEWS = [
  { id: 'catalog', label: 'Produtos' },
  { id: 'company', label: 'Pedidos da empresa' },
]

function AppContent() {
  const [view, setView] = useState('catalog')
  const companyId = import.meta.env.VITE_ESTABLISHMENT_ID || '1'
  const { items, isOpen, closeCart, incrementItem, decrementItem } = useCart()

  const navigate = (nextView) => {
    closeCart()
    setView(nextView)
  }

  const goToPayment = () => navigate('checkout')

  return (
    <div className={`app-shell${view === 'checkout' ? ' app-shell--checkout' : ''}`}>
      {view !== 'checkout' && <header className="app-header">
        <a className="app-brand" href="/" onClick={(event) => { event.preventDefault(); navigate('catalog') }}>
          <span className="app-brand__mark" aria-hidden="true">P</span>
          <span><strong>Pede Campus</strong><small>Pedidos do campus</small></span>
        </a>

        <nav className="app-nav" aria-label="Navegação principal">
          {VIEWS.map((item) => (
            <button key={item.id} type="button" className={view === item.id ? 'is-active' : ''} aria-current={view === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>

      </header>}

      <main className="app-main">
        {view === 'catalog' && <Catalog key={companyId} companyId={companyId} />}
        {view === 'checkout' && <CheckoutPage onBack={() => navigate('catalog')} />}
        {view === 'company' && <CompanyOrderQueue />}
      </main>

      <CartSidebar
        isOpen={isOpen}
        items={items}
        onClose={closeCart}
        onIncrement={incrementItem}
        onDecrement={decrementItem}
        onCheckout={goToPayment}
      />
    </div>
  )
}

function App() {
  return <CartProvider><AppContent /></CartProvider>
}

export default App
