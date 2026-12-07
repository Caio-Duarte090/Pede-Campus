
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
import { WireframeLayout } from './features/establishments/Wireframe.jsx'

import {
  CustomerDashboard,
  CustomerOrders,
  CustomerRewards,
  CustomerProfile,
  CustomerNotifications,
} from './features/customer/CustomerPages.jsx'

import {
  CompanyDashboard,
  CompanyProducts,
  CompanyInventory,
  CompanyPromotions,
  CompanyProfile,
  CompanyOrdersPage,
  CompanyLoyalty,
} from './features/company-workspace/CompanyWorkspace.jsx'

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

function navigate(path) {
  window.location.hash = path
}

function AppContent() {
  const route = useSyncExternalStore(subscribeToRoute, getRoute)
  const [query, setQuery] = useState('')

  const {
    items,
    isOpen,
    openCart,
    closeCart,
    unitCount,
    incrementItem,
    decrementItem,
    selectedPromotion,
    setSelectedPromotion,
  } = useCart()

  const [campusSelecionado, setCampusSelecionado] = useState({
    id: 1,
    nome: 'Campus Central',
    endereco: 'Rua das Palmeiras, 100',
  })

  const isCheckout = route === '/checkout'
  const isLogin = route === '/login' || route === '/login-empresa'
  const isForgotPassword = route === '/esqueci-senha'
  const isCustomerRegistration = route === '/cadastro'
  const isCompanyRegistration = route === '/cadastro-empresa'
  const isCompany = route === '/empresa' || route.startsWith('/empresa/')
  const isTracking = route === '/acompanhar-pedido'

  const tipoConta = sessionStorage.getItem('pedeCampusTipo')
  const token = sessionStorage.getItem('pedeCampusToken')

  const hasCustomerSession =
    tipoConta === 'cliente' && Boolean(token)

  const isAuthorizedCompany =
    isCompany &&
    tipoConta === 'empresa' &&
    Boolean(token)

  const companyId = /^\/estabelecimentos\/([0-9]+)$/.exec(route)?.[1]

  const customerRoutes = [
    '/painel',
    '/pedidos',
    '/selos',
    '/perfil',
    '/notificacoes',
  ]

  const protectedCustomerRoutes = [
    '/painel',
    '/pedidos',
    '/selos',
    '/perfil',
    '/notificacoes',
  ]

  const isProtectedCustomerRoute =
    protectedCustomerRoutes.includes(route)

  const isCustomer =
    route === '/' ||
    Boolean(companyId) ||
    customerRoutes.includes(route)

  useEffect(() => {
    window.scrollTo(0, 0)

    // Visitantes não podem acessar páginas pessoais.
    if (isProtectedCustomerRoute && !hasCustomerSession) {
      navigate('/login')
      return
    }

    // Clientes não podem acessar a área da empresa.
    if (isCompany && !isAuthorizedCompany) {
      navigate(hasCustomerSession ? '/' : '/login')
    }
  }, [
    route,
    isProtectedCustomerRoute,
    hasCustomerSession,
    isCompany,
    isAuthorizedCompany,
  ])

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

      {/* Páginas exclusivas do cliente autenticado */}
      {hasCustomerSession && route === '/painel' && (
        <CustomerDashboard />
      )}

      {hasCustomerSession && route === '/pedidos' && (
        <CustomerOrders />
      )}

      {hasCustomerSession && route === '/selos' && (
        <CustomerRewards />
      )}

      {hasCustomerSession && route === '/perfil' && (
        <CustomerProfile />
      )}

      {hasCustomerSession && route === '/notificacoes' && (
        <CustomerNotifications />
      )}

      {isTracking && (
        <WireframeLayout
          query={query}
          setQuery={setQuery}
          count={unitCount}
          openCart={openCart}
          campusSelecionado={campusSelecionado}
          setCampusSelecionado={setCampusSelecionado}
        >
          <div className="orders-page">
            <OrderTracking />
          </div>
        </WireframeLayout>
      )}

      {!isCustomer &&
        !isTracking &&
        (!isCompany || isAuthorizedCompany) && (
          <div className="app-main">
            {isCheckout && (
              <CheckoutPage onBack={returnFromPayment} />
            )}

            {isLogin && (
              <Login
                tipoInicial={
                  route === '/login-empresa' ? 'empresa' : 'cliente'
                }
              />
            )}

            {isForgotPassword && <EsqueciSenha />}

            {isCustomerRegistration && <CadastroUsuario />}

            {isCompanyRegistration && <CadastroEmpresa />}

            {isAuthorizedCompany && route === '/empresa' && (
              <CompanyDashboard />
            )}

            {isAuthorizedCompany && route === '/empresa/pedidos' && (
              <CompanyOrdersPage />
            )}

            {isAuthorizedCompany && route === '/empresa/produtos' && (
              <CompanyProducts />
            )}

            {isAuthorizedCompany && route === '/empresa/estoque' && (
              <CompanyInventory />
            )}

            {isAuthorizedCompany && route === '/empresa/promocoes' && (
              <CompanyPromotions />
            )}

            {isAuthorizedCompany && route === '/empresa/perfil' && (
              <CompanyProfile />
            )}

            {isAuthorizedCompany && route === '/empresa/fidelidade' && (
              <CompanyLoyalty />
            )}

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
        selectedPromotion={selectedPromotion}
        setSelectedPromotion={setSelectedPromotion}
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
