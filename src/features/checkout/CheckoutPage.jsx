import { useRef, useState } from 'react'
import { useCart } from '../cart/useCart.js'
import { cancelOrder, createOrder } from './checkoutApi.js'
import { formatBRL, makeOrderPayload, orderErrorMessage, reviewCart } from './checkoutModel.js'
import CheckoutSummary from './CheckoutSummary.jsx'
import './checkout.css'

function CheckoutPage({ onBack }) {
  const { items, clearCart } = useCart()
  const cart = reviewCart(items)
  const [storeId] = useState(cart.companyId)
  const [order, setOrder] = useState(null)
  const [pending, setPending] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('pix')
  const [error, setError] = useState('')
  const [cancelPrompt, setCancelPrompt] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const idempotencyRef = useRef({ signature: '', key: '' })

  const submitOrder = async () => {
    if (!cart.canSubmit || pending) return
    const signature = JSON.stringify({ companyId: cart.companyId, paymentMethod, items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })) })
    if (idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: globalThis.crypto?.randomUUID?.() || '' }
    }
    if (!idempotencyRef.current.key) {
      setError('Este navegador não conseguiu preparar o envio seguro. Atualize a página e tente novamente.')
      return
    }

    setPending(true)
    setError('')
    try {
      const created = await createOrder({
        ...makeOrderPayload(cart, idempotencyRef.current.key),
        paymentMethod,
      })

      if (!created || !created.orderId || !created.status) {
        throw new Error('Invalid order response')
      }

      sessionStorage.setItem('ultimoPedidoId', String(created.orderId))

      setOrder(created)
      clearCart()
    } catch (requestError) {
      setError(orderErrorMessage(requestError))
    } finally {
      setPending(false)
    }
  }

  const confirmCancel = async () => {
    if (!order?.orderId || pending) return
    setPending(true)
    setCancelError('')
    try {
      const canceled = await cancelOrder(order.orderId)
      setOrder((current) => ({ ...current, ...canceled }))
      setCancelPrompt(false)
    } catch (requestError) {
      setCancelError(requestError?.status === 401
        ? 'Entre na sua conta para cancelar este pedido.'
        : 'Não foi possível cancelar o pedido. Tente novamente.')
    } finally {
      setPending(false)
    }
  }

  const backToStore = () => onBack(storeId, false)
  const backToCart = () => onBack(storeId, true)
  const isCanceled = order?.status === 'canceled' || order?.status === 'cancelled' || order?.status === 'cancelado'
  const canCancel = ['pending', 'awaiting_payment', 'aguardando_pagamento'].includes(String(order?.status).toLowerCase())

  return (
    <main className="checkout">
      {!order && cart.status === 'ready' && <nav className="checkout-progress" aria-label="Etapas do pedido">
        <span className="is-complete"><i>✓</i>Empresa</span><b /><span className="is-complete"><i>✓</i>Cardápio</span><b /><span className="is-current"><i>3</i>Pagamento</span><b /><span><i>4</i>Retirada</span>
      </nav>}
      <header className="checkout__header">
        {!order && <p className="checkout__step">FINALIZAR PEDIDO</p>}
        <h1>{order ? (isCanceled ? 'Pedido cancelado' : 'Pedido confirmado') : 'Pagamento'}</h1>
        <p className="checkout__intro">{order ? 'Confira as informações para retirar seu pedido.' : 'Escolha como deseja pagar e confira os dados do seu pedido.'}</p>
      </header>

      {order ? (
        <section className="checkout__confirmation" aria-live="polite">
          <span className={`checkout__confirmation-icon${isCanceled ? ' is-canceled' : ''}`} aria-hidden="true">{isCanceled ? '×' : '✓'}</span>
          <p className="checkout__label">{isCanceled ? 'Status' : 'Código de retirada'}</p>
          <h2>{isCanceled ? 'Cancelado' : (order.pickupCode || 'Pedido registrado')}</h2>
          <dl className="checkout__order-details">
            <div><dt>Status</dt><dd>{order.status}</dd></div>
            <div><dt>Total confirmado</dt><dd>{formatBRL(order.totalCents || 0)}</dd></div>
            <div><dt>Local de retirada</dt><dd>{order.pickupLocation || order.companyName || 'Consulte o estabelecimento'}</dd></div>
          </dl>
          <p className="checkout__payment checkout__payment--confirmation"><span aria-hidden="true">✓</span><span><strong>{order.paymentMethod === 'cartao' ? 'Cartão' : 'Pix'} selecionado</strong><br />A forma de pagamento foi registrada para este pedido.</span></p>
          {!isCanceled && canCancel && (
            <div className="checkout__cancel-area">
              {cancelPrompt ? <div className="checkout__cancel-confirm" role="group" aria-label="Confirmar cancelamento">
                <p>Deseja cancelar este pedido? O estoque será restaurado.</p>
                <button type="button" className="checkout__button checkout__button--danger" disabled={pending} onClick={confirmCancel}>{pending ? 'Cancelando…' : 'Sim, cancelar pedido'}</button>
                <button type="button" className="checkout__text-button" disabled={pending} onClick={() => setCancelPrompt(false)}>Manter pedido</button>
              </div> : <button type="button" className="checkout__text-button" disabled={pending} onClick={() => setCancelPrompt(true)}>Cancelar pedido</button>}
              {cancelError && <p className="checkout__error" role="alert">{cancelError}</p>}
            </div>
          )}
          <button type="button" className="checkout__button checkout__button--secondary" onClick={backToStore}>Voltar à loja</button>
          <button
            type="button"
            className="checkout__button"
            onClick={() => {
              window.location.hash = '#/pedidos'
            }}
          >Acompanhar pedido</button>
        </section>
      ) : cart.status === 'empty' ? (
        <section className="checkout__empty" role="status"><h2>Seu carrinho está vazio</h2><p>Adicione itens antes de finalizar o pedido.</p><button className="checkout__button checkout__button--secondary" onClick={backToStore} type="button">Voltar à loja</button></section>
      ) : cart.status !== 'ready' ? (
        <section className="checkout__empty"><p className="checkout__error" role="alert">{cart.message || 'Os dados do carrinho precisam ser revisados.'}</p><button className="checkout__button checkout__button--secondary" onClick={backToCart} type="button">Voltar ao carrinho</button></section>
      ) : (
        <div className="checkout__layout">
          <section className="checkout__payment-card" aria-labelledby="payment-title">
            <p className="checkout__label">FORMA DE PAGAMENTO</p>
            <h2 id="payment-title">Como você quer pagar?</h2>
            <div className="checkout__payment-options" role="radiogroup" aria-labelledby="payment-title">
              <label className={`checkout__payment-option${paymentMethod === 'pix' ? ' is-selected' : ''}`}>
                <input className="checkout__payment-input" type="radio" name="payment-method" value="pix"
                  checked={paymentMethod === 'pix'} disabled={pending} onChange={(event) => setPaymentMethod(event.target.value)} />
                <span className="checkout__method-icon">P</span><span className="checkout__method-copy"><strong>Pix</strong><small>Transferência via Pix</small></span><span className="checkout__radio" aria-hidden="true">{paymentMethod === 'pix' ? '✓' : ''}</span>
              </label>
              <label className={`checkout__payment-option${paymentMethod === 'cartao' ? ' is-selected' : ''}`}>
                <input className="checkout__payment-input" type="radio" name="payment-method" value="cartao"
                  checked={paymentMethod === 'cartao'} disabled={pending} onChange={(event) => setPaymentMethod(event.target.value)} />
                <span className="checkout__method-icon">C</span><span className="checkout__method-copy"><strong>Cartão</strong><small>Crédito ou débito</small></span><span className="checkout__radio" aria-hidden="true">{paymentMethod === 'cartao' ? '✓' : ''}</span>
              </label>
            </div>
            <p className="checkout__payment-hint"><span className="checkout__method-icon" aria-hidden="true">{paymentMethod === 'pix' ? 'P' : 'C'}</span><span>{paymentMethod === 'pix' ? 'O Pix será registrado como pendente. A geração do código depende da integração do provedor de pagamento.' : 'O cartão será registrado como pendente. A cobrança depende da integração do provedor de pagamento.'}</span></p>
          </section>
          <section className="checkout__review checkout__review--summary" aria-labelledby="checkout-items-title">
            <div className="checkout__section-heading"><div><p className="checkout__label">RESUMO</p><h2 id="checkout-items-title">Seu pedido</h2></div><span className="checkout__count">{cart.items.length} {cart.items.length === 1 ? 'item' : 'itens'}</span></div>
            <CheckoutSummary cart={cart} />
            <ul className="checkout__items">
              {cart.items.map((item) => <li key={item.productId} className="checkout__item">
                <div className="checkout__item-main"><h3>{item.name}</h3><p>{formatBRL(item.unitPriceCents)} cada</p></div>
                <span className="checkout__quantity">Qtd. {item.quantity}</span>
                <strong className="checkout__subtotal">{formatBRL(item.unitPriceCents * item.quantity)}</strong>
              </li>)}
            </ul>
            {error && <p className="checkout__error" role="alert">{error}</p>}
            <div className="checkout__actions"><button type="button" className="checkout__button checkout__button--secondary" onClick={backToCart}>Voltar ao carrinho</button><button type="button" className="checkout__button" disabled={!cart.canSubmit || pending} onClick={submitOrder}>{pending ? 'Confirmando…' : 'Confirmar pedido'}</button></div>
            {pending && <p className="checkout__loading" role="status">Enviando seu pedido com segurança…</p>}
            <p className="checkout__secure-note">Ao enviar, o servidor valida novamente o preço e o estoque.</p>
          </section>
        </div>
      )}
      <nav className="checkout-bottom-nav" aria-label="Navegação do aplicativo">
        <span><i aria-hidden="true">⌂</i>Início</span><span><i aria-hidden="true">♙</i>Selos</span><span><i aria-hidden="true">▤</i>Pedidos</span><span><i aria-hidden="true">♙</i>Perfil</span>
      </nav>
    </main>
  )
}

export default CheckoutPage
