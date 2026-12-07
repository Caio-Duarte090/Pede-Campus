import { useEffect, useRef, useState } from 'react'
import { useCart } from '../cart/useCart.js'
import { cancelOrder, createAsaasPayment, createOrder, getOrder } from './checkoutApi.js'
import { formatBRL, makeOrderPayload, orderErrorMessage, reviewCart } from './checkoutModel.js'
import CheckoutSummary from './CheckoutSummary.jsx'
import './checkout.css'

function isCanceledOrder(order) {
  return ['canceled', 'cancelled', 'cancelado'].includes(String(order?.status || '').toLowerCase())
}

function CheckoutPage({ onBack }) {
  const { items, clearCart } = useCart()
  const cart = reviewCart(items)
  const [storeId] = useState(cart.companyId)
  const [order, setOrder] = useState(null)
  const [paymentInfo, setPaymentInfo] = useState(null)
  const [paymentError, setPaymentError] = useState('')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [pending, setPending] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('pix')
  const [promotions, setPromotions] = useState([])
  const [promotionId, setPromotionId] = useState('')
  const [error, setError] = useState('')
  const [cancelPrompt, setCancelPrompt] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const idempotencyRef = useRef({ signature: '', key: '' })
  useEffect(() => {
    if (!storeId) return
    fetch(`/api/estabelecimentos/${storeId}/promocoes`).then(r => r.ok ? r.json() : []).then(data => setPromotions(Array.isArray(data) ? data : [])).catch(() => setPromotions([]))
  }, [storeId])
  useEffect(() => {
    if (!order?.orderId || order.paymentStatus === 'aprovado' || isCanceledOrder(order)) return
    const timer = window.setInterval(async () => {
      try {
        const refreshed = await getOrder(order.orderId)
        setOrder((current) => current?.orderId === refreshed.orderId ? { ...current, ...refreshed } : current)
      } catch { /* Mantém a tela atual se a consulta falhar temporariamente. */ }
    }, 5000)
    return () => window.clearInterval(timer)
  }, [order?.orderId, order?.paymentStatus])
  const selectedPromotion = promotions.find(p => String(p.promotionId) === promotionId)
  const subtotalEstimate = cart.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0)
  const discountEstimate = selectedPromotion ? Math.round(subtotalEstimate * selectedPromotion.discount / 100) : 0

  const submitOrder = async () => {
    if (!cart.canSubmit || pending) return
    const signature = JSON.stringify({ companyId: cart.companyId, paymentMethod, promotionId: promotionId ? Number(promotionId) : null, items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })) })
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
        promotionId: promotionId ? Number(promotionId) : null,
      })

      if (!created || !created.orderId || !created.status) {
        throw new Error('Invalid order response')
      }

      sessionStorage.setItem('ultimoPedidoId', String(created.orderId))
      setOrder(created)
      clearCart()
      try {
        const payment = await createAsaasPayment(created.orderId, paymentMethod, cpfCnpj)
        setPaymentInfo(payment)
      } catch (paymentRequestError) {
        setPaymentError(paymentRequestError.message || 'Pedido criado, mas não foi possível gerar a cobrança. Tente novamente.')
      }

      try {
        const savedOrders = JSON.parse(localStorage.getItem('pedeCampusPedidos') || '[]')
        const orderHistory = Array.isArray(savedOrders) ? savedOrders : []
        localStorage.setItem('pedeCampusPedidos', JSON.stringify([
          {
            ...created,
            companyName: created.companyName || cart.items[0]?.companyName || 'Estabelecimento',
            status: created.preparationStatus || created.status || 'recebido',
            createdAt: new Date().toISOString(),
          },
          ...orderHistory.filter((item) => String(item.orderId) !== String(created.orderId)),
        ]))
      } catch {
        console.warn('Não foi possível salvar o histórico local do pedido.')
      }

    } catch (requestError) {
      setError(orderErrorMessage(requestError))
    } finally {
      setPending(false)
    }
  }

  const retryPayment = async () => {
    if (!order?.orderId || pending) return
    setPending(true)
    setPaymentError('')
    try {
      const payment = await createAsaasPayment(order.orderId, paymentMethod, cpfCnpj)
      setPaymentInfo(payment)
    } catch (requestError) {
      setPaymentError(requestError.message || 'Não foi possível gerar a cobrança.')
    } finally { setPending(false) }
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
  const isCanceled = isCanceledOrder(order)
  const canCancel = ['pending', 'awaiting_payment', 'aguardando_pagamento'].includes(String(order?.status).toLowerCase())

  return (
    <main className="checkout">
      {!order && cart.status === 'ready' && <nav className="checkout-progress" aria-label="Etapas do pedido">
        <span className="is-complete"><i>✓</i>Empresa</span><b /><span className="is-complete"><i>✓</i>Cardápio</span><b /><span className="is-current"><i>3</i>Pagamento</span><b /><span><i>4</i>Retirada</span>
      </nav>}
      <header className="checkout__header">
        {!order && <p className="checkout__step">FINALIZAR PEDIDO</p>}
        <h1>{order ? (isCanceled ? 'Pedido cancelado' : order.paymentStatus === 'aprovado' ? 'Pagamento confirmado' : 'Aguardando pagamento') : 'Pagamento'}</h1>
        <p className="checkout__intro">{order ? 'Confira as informações para retirar seu pedido.' : 'Escolha como deseja pagar e confira os dados do seu pedido.'}</p>
      </header>

      {order ? (
        <section className="checkout__confirmation" aria-live="polite">
          <span className={`checkout__confirmation-icon${isCanceled ? ' is-canceled' : ''}`} aria-hidden="true">{isCanceled ? '×' : '✓'}</span>
          <p className="checkout__label">{isCanceled ? 'Status' : 'Código de retirada'}</p>
          <h2>{isCanceled ? 'Cancelado' : (order.paymentStatus === 'aprovado' ? (order.pickupCode || 'Pagamento aprovado') : 'Finalize o pagamento')}</h2>
          <dl className="checkout__order-details">
            <div><dt>Status do pagamento</dt><dd>{order.paymentStatus || 'pendente'}</dd></div>
            <div><dt>Total confirmado</dt><dd>{formatBRL(order.totalCents || 0)}</dd></div>
            <div><dt>Local de retirada</dt><dd>{order.pickupLocation || order.companyName || 'Consulte o estabelecimento'}</dd></div>
          </dl>
          <section className="checkout__payment checkout__payment--confirmation" aria-live="polite">
            <span aria-hidden="true">✓</span>
            <div><strong>{order.paymentMethod === 'cartao' ? 'Pagamento com cartão' : 'Pagamento via Pix'}</strong><br />
              {paymentInfo?.pix?.encodedImage ? <div className="asaas-pix-payment">
                <p>Escaneie o QR Code com o aplicativo do seu banco:</p>
                <img className="asaas-pix-qr" src={`data:image/png;base64,${paymentInfo.pix.encodedImage}`} alt="QR Code Pix para pagamento" />
                <label htmlFor="asaas-pix-copy">Pix copia e cola</label>
                <textarea id="asaas-pix-copy" readOnly value={paymentInfo.pix.payload || ''} rows={3} />
                <button type="button" className="checkout__button checkout__button--secondary" onClick={() => navigator.clipboard?.writeText(paymentInfo.pix.payload || '')}>Copiar código Pix</button>
                <small>Esta tela consulta automaticamente o status do pagamento. Após a confirmação, o código de retirada será exibido.</small>
              </div> : paymentInfo?.invoiceUrl ? <div className="asaas-card-payment">
                <p>Para cadastrar o cartão com segurança, finalize o pagamento na página protegida do Asaas.</p>
                <a className="checkout__button" href={paymentInfo.invoiceUrl} target="_blank" rel="noreferrer">Cadastrar cartão e pagar</a>
              </div> : <p>Pedido registrado. {paymentError || 'Aguardando geração dos dados de pagamento.'}</p>}
              {paymentError && <p className="checkout__error" role="alert">{paymentError}</p>}
              {!paymentInfo && <button type="button" className="checkout__button checkout__button--secondary" disabled={pending} onClick={retryPayment}>{pending ? 'Gerando cobrança…' : 'Tentar gerar pagamento novamente'}</button>}
            </div>
          </section>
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
            <div className="asaas-cpf-field">
              <label htmlFor="asaas-cpf-cnpj">CPF ou CNPJ do pagador</label>
              <input id="asaas-cpf-cnpj" type="text" inputMode="numeric" autoComplete="off" maxLength={18} placeholder="Digite somente números ou com pontuação" value={cpfCnpj} disabled={pending} onChange={(event) => setCpfCnpj(event.target.value)} />
              <small>Necessário para cadastrar o pagador no Asaas. O PedeCampus envia esse dado ao provedor para gerar a cobrança.</small>
            </div>
            <p className="checkout__payment-hint"><span className="checkout__method-icon" aria-hidden="true">{paymentMethod === 'pix' ? 'P' : 'C'}</span><span>{paymentMethod === 'pix' ? 'Ao confirmar, será gerado um QR Code Pix pelo Asaas.' : 'Ao confirmar, você será direcionado ao ambiente seguro do Asaas para cadastrar o cartão e pagar.'}</span></p>
          </section>
          <section className="checkout__review checkout__review--summary" aria-labelledby="checkout-items-title">
            <div className="checkout__section-heading"><div><p className="checkout__label">RESUMO</p><h2 id="checkout-items-title">Seu pedido</h2></div><span className="checkout__count">{cart.items.length} {cart.items.length === 1 ? 'item' : 'itens'}</span></div>
            {promotions.length > 0 && <section className="checkout-promotion"><label htmlFor="checkout-promotion-select">Aplicar promoção cadastrada</label><select id="checkout-promotion-select" value={promotionId} disabled={pending} onChange={e => { setPromotionId(e.target.value); idempotencyRef.current = { signature: '', key: '' } }}><option value="">Não aplicar promoção</option>{promotions.map(p => <option key={p.promotionId} value={p.promotionId}>{p.title} — {p.discount}% OFF</option>)}</select></section>}
            <CheckoutSummary cart={cart} discountCents={discountEstimate} />

            <ul className="checkout__items">
              {cart.items.map((item) => <li key={item.productId} className="checkout__item">
                <div className="checkout__item-main"><h3>{item.name}</h3><p>{formatBRL(item.unitPriceCents)} cada</p></div>
                <span className="checkout__quantity">Qtd. {item.quantity}</span>
                <strong className="checkout__subtotal">{formatBRL(item.unitPriceCents * item.quantity)}</strong>
              </li>)}
            </ul>
            {error && <p className="checkout__error" role="alert">{error}</p>}
            <div className="checkout__actions"><button type="button" className="checkout__button checkout__button--secondary" onClick={backToCart}>Voltar ao carrinho</button><button type="button" className="checkout__button" disabled={!cart.canSubmit || pending || ![11, 14].includes(cpfCnpj.replace(/\D/g, '').length)} onClick={submitOrder}>{pending ? 'Confirmando…' : 'Confirmar pedido'}</button></div>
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
