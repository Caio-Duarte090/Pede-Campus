
import { useEffect, useState, useSyncExternalStore } from 'react'
import './App.css'

import BrandLogo from './components/BrandLogo.jsx'
import Sidebar from './components/Sidebar.jsx'
import Header from './components/Header.jsx'
import OrderTracking from './components/OrderTracking.jsx'

import { CartProvider } from './features/cart/CartContext.jsx'
import CartSidebar from './features/cart/CartSidebar.jsx'
import { useCart } from './features/cart/useCart.js'

import CheckoutPage from './features/checkout/CheckoutPage.jsx'
import CompanyOrderQueue from './features/company-orders/CompanyOrderQueue.jsx'
import Establishments from './features/establishments/Establishments.jsx'
import Login from './features/auth/Login.jsx'

function subscribeToRoute(listener) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function getRoute() {
  return window.location.hash.slice(1) || '/'
}

function navigate(path) {
  window.location.hash = path
}

function AppContent() {
  const route = useSyncExternalStore(subscribeToRoute, getRoute)

  const {
    items,
    isOpen,
    openCart,
    closeCart,
    unitCount,
    incrementItem,
    decrementItem
  } = useCart()

  const [campusSelecionado, setCampusSelecionado] = useState({
    id: 1,
    nome: 'Campus Central',
    endereco: 'Rua das Palmeiras, 100'
  })

  const isCheckout = route === '/checkout'
  const isLogin = route === '/login'
  const isCompany = route === '/empresa'
  const isOrders = route === '/pedidos'

  const companyId = /^\/estabelecimentos\/([0-9]+)$/.exec(route)?.[1]
  const isCustomer = route === '/' || Boolean(companyId)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  function goToPayment() {
    closeCart()
    navigate('/checkout')
  }

  function returnFromPayment(storeId, reopenCart) {
    navigate(storeId ? `/estabelecimentos/${storeId}` : '/')
    if (reopenCart) openCart()
  }

  return (
    <div
      className={
        isCustomer
          ? 'pedecampus-customer-shell'
          : `app-shell${isCheckout ? ' app-shell--checkout' : ''}`
      }
    >
      {!isCustomer && !isCheckout && !isLogin && !isOrders && (
        <header className="app-header">
          <a className="app-brand" href="#/" aria-label="Pede Campus">
            <BrandLogo />
          </a>

          <nav className="app-nav" aria-label="Navegação principal">
            <a href="#/" aria-current={route === '/' ? 'page' : undefined}>
              Empresas
            </a>

            <a
              href="#/empresa"
              aria-current={isCompany ? 'page' : undefined}
            >
              Pedidos da empresa
            </a>

            {unitCount > 0 && (
              <button type="button" onClick={openCart}>
                Carrinho ({unitCount})
              </button>
            )}
          </nav>
        </header>
      )}

      {isCustomer && <Establishments companyId={companyId} />}

      {isOrders && (
        <>
          <Sidebar />

          <div className="orders-page">
            <Header
              quantidadeCarrinho={unitCount}
              campusSelecionado={campusSelecionado}
              setCampusSelecionado={setCampusSelecionado}
            />

            <OrderTracking />
          </div>
        </>
      )}

      {!isCustomer && !isOrders && (
        <div className="app-main">
          {isCheckout && <CheckoutPage onBack={returnFromPayment} />}
          {isLogin && <Login />}
          {isCompany && <CompanyOrderQueue />}

          {!isCheckout && !isCompany && !isLogin && (
            <section className="establishments">
              <h1>Página não encontrada</h1>
              <a href="#/">Voltar para empresas</a>
            </section>
          )}
        </div>
      )}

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
  return (
    <CartProvider>
      <AppContent />
    </CartProvider>
  )
}

export default App
