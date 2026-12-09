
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
import Establishments from './features/establishments/Establishments.jsx'
import { CustomerDashboard, CustomerOrders, CustomerRewards, CustomerProfile, CustomerNotifications } from './features/customer/CustomerPages.jsx'
import { CompanyDashboard, CompanyProducts, CompanyInventory, CompanyPromotions, CompanyProfile, CompanyOrdersPage, CompanyLoyalty } from './features/company-workspace/CompanyWorkspace.jsx'

import Login from './features/auth/Login.jsx'
import CadastroUsuario from './features/auth/CadastroUsuario.jsx'
import { CadastroEmpresa } from './features/auth/CadastroEmpresa.jsx'
import EsqueciSenha from './features/auth/esqueci-senha/EsqueciSenha.jsx'

function subscribeToRoute(listener) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function getRoute() {
  return window.location.hash.slice(1) || '/'
}

function getAccountType() {
  return sessionStorage.getItem('pedeCampusTipo')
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
    decrementItem,
  } = useCart()

  // Estado global do campus selecionado
  const [campusSelecionado, setCampusSelecionado] = useState({
    id: 1,
    nome: 'Campus Central',
    endereco: 'Rua das Palmeiras, 100',
  })

  const mercadoPagoReturn = route === '/' && Boolean(new URLSearchParams(window.location.search).get('mp_order'))
  const asaasOrderId = /^\/checkout\/asaas\/([1-9]\d{0,9})$/.exec(route)?.[1]
  const isCheckout = route === '/checkout' || Boolean(asaasOrderId) || mercadoPagoReturn
  const isLogin = route === '/login' || route === '/login-empresa'
  const isForgotPassword = route === '/esqueci-senha'
  const isCustomerRegistration = route === '/cadastro'
  const isCompany = route === '/empresa' || route.startsWith('/empresa/')
  const tipoConta = useSyncExternalStore(subscribeToRoute, getAccountType)
  const isAuthorizedCompany = isCompany && tipoConta === 'empresa'
  const isCompanyRegistration = route === '/cadastro-empresa'
  const trackingId = route.match(/^\/acompanhar-pedido\/([^/]+)$/)?.[1]
  const isTracking = route === '/acompanhar-pedido' || Boolean(trackingId)

  const companyId = /^\/estabelecimentos\/([0-9]+)$/.exec(route)?.[1]
  const customerRoutes = ['/painel', '/pedidos', '/selos', '/perfil', '/notificacoes']
  const isCustomer = !mercadoPagoReturn && (route === '/' || Boolean(companyId) || customerRoutes.includes(route))

  useEffect(() => {
    window.scrollTo(0, 0)
    if (isCompany && tipoConta !== 'empresa') {
      window.location.hash = tipoConta === 'cliente' ? '/' : '/login-empresa'
    }
  }, [route, isCompany, tipoConta])

  function goToPayment() {
    closeCart()
    navigate('/checkout')
  }

  function returnFromPayment(storeId, reopenCart) {
    navigate(storeId ? `/estabelecimentos/${storeId}` : '/')

    if (reopenCart) {
      openCart()
    }
  }

  return (
    <div
      className={
        isCustomer
          ? 'pedecampus-customer-shell'
          : `app-shell${isCheckout ? ' app-shell--checkout' : ''}`
      }
    >
      {!isCustomer &&
        !isTracking &&
        !isCompany &&
        !isCheckout &&
        !isLogin &&
        !isForgotPassword &&
        !isCustomerRegistration &&
        !isCompanyRegistration && (
          <header className="app-header">
            <a className="app-brand" href="#/" aria-label="Pede Campus">
              <BrandLogo />
            </a>

            <nav className="app-nav" aria-label="Navegação principal">
              <a
                href="#/"
                aria-current={route === '/' ? 'page' : undefined}
              >
                Empresas
              </a>

              {!companyId && unitCount > 0 && (
                <button type="button" onClick={openCart}>
                  Carrinho ({unitCount})
                </button>
              )}
            </nav>
          </header>
        )}

      {isCustomer && (route === '/' || Boolean(companyId)) && (
        <Establishments
          companyId={companyId}
          campusSelecionado={campusSelecionado}
          setCampusSelecionado={setCampusSelecionado}
        />
      )}

      {route === '/painel' && <CustomerDashboard />}
      {route === '/pedidos' && <CustomerOrders />}
      {route === '/selos' && <CustomerRewards />}
      {route === '/perfil' && <CustomerProfile />}
      {route === '/notificacoes' && <CustomerNotifications />}

      {isTracking && (
        <>
          <Sidebar />

          <div className="orders-page">
            <Header
              quantidadeCarrinho={unitCount}
              campusSelecionado={campusSelecionado}
              setCampusSelecionado={setCampusSelecionado}
            />

            <OrderTracking key={trackingId || "latest"} orderId={trackingId} />
          </div>
        </>
      )}

      {!isCustomer && !isTracking && (!isCompany || isAuthorizedCompany) && (
        <div className="app-main">
          {isCheckout && (
            <CheckoutPage key={asaasOrderId || 'checkout'} onBack={returnFromPayment} resumeAsaasOrder={asaasOrderId} />
          )}

          {isLogin && <Login key={route} tipoInicial={route === '/login-empresa' ? 'empresa' : 'cliente'} />}

          {isForgotPassword && <EsqueciSenha />}

          {isCustomerRegistration && <CadastroUsuario />}

          {isCompanyRegistration && <CadastroEmpresa />}

          {isAuthorizedCompany && route === '/empresa' && <CompanyDashboard />}
          {isAuthorizedCompany && route === '/empresa/pedidos' && <CompanyOrdersPage />}
          {isAuthorizedCompany && route === '/empresa/produtos' && <CompanyProducts />}
          {isAuthorizedCompany && route === '/empresa/estoque' && <CompanyInventory />}
          {isAuthorizedCompany && route === '/empresa/promocoes' && <CompanyPromotions />}
          {isAuthorizedCompany && route === '/empresa/fidelidade' && <CompanyLoyalty />}
          {isAuthorizedCompany && route === '/empresa/perfil' && <CompanyProfile />}

          {!isCheckout &&
            !isCompany &&
            !isLogin &&
            !isForgotPassword &&
            !isCustomerRegistration &&
            !isCompanyRegistration && (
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
