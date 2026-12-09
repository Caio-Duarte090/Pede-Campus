import { useEffect, useRef, useState } from 'react'
import BrandLogo from '../../components/BrandLogo.jsx'
import Login from '../auth/Login.jsx'
import { useCart } from '../cart/useCart.js'
import { cancelOrder, createAsaasPayment, createMercadoPagoPayment, createOrder, getAsaasPayment, getOrder, getPaymentConfig, syncMercadoPagoPayment } from './checkoutApi.js'
import { formatBRL, makeOrderPayload, orderErrorMessage, reviewCart } from './checkoutModel.js'
import CheckoutSummary from './CheckoutSummary.jsx'
import './checkout.css'

function hasCustomerSession() {
  return sessionStorage.getItem('pedeCampusTipo') === 'cliente' && Boolean(sessionStorage.getItem('pedeCampusToken'))
}

function isCanceledOrder(order) {
  return ['canceled', 'cancelled', 'cancelado'].includes(String(order?.status || '').toLowerCase())
}

function getPaymentReturn() {
  const params = new URLSearchParams(window.location.search)
  const marketplaceOrder = params.get('mp_order')
  const orderId = marketplaceOrder
  if (!/^[1-9]\d{0,9}$/.test(orderId || '')) return null
  const paymentId = marketplaceOrder && (params.get('payment_id') || params.get('collection_id'))
  return {
    orderId,
    paymentId: /^[1-9]\d{0,29}$/.test(paymentId || '') ? paymentId : null,
  }
}

function CheckoutPage({ onBack, resumeAsaasOrder }) {
  const { items, clearCart } = useCart()
  const cart = reviewCart(items)
  const [storeId] = useState(cart.companyId)
  const [order, setOrder] = useState(null)
  const [paymentInfo, setPaymentInfo] = useState(null)
  const [paymentError, setPaymentError] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const [needsDocument, setNeedsDocument] = useState(true)
  const pixCodeField = useRef(null)
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [pending, setPending] = useState(false)
  const [loginAction, setLoginAction] = useState(null)
  const [paymentMethod, setPaymentMethod] = useState('pix')
  const [paymentConfig, setPaymentConfig] = useState(null)
  const [providerError, setProviderError] = useState('')
  const [promotions, setPromotions] = useState([])
  const [promotionId, setPromotionId] = useState('')
  const [error, setError] = useState('')
  const [cancelPrompt, setCancelPrompt] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const idempotencyRef = useRef({ signature: '', key: '' })

  const createdAsaasOrder = useRef(null)
  const [redirectReturn] = useState(getPaymentReturn)
  const returnedOrderId = resumeAsaasOrder || redirectReturn?.orderId
  const returnedPaymentId = resumeAsaasOrder ? null : redirectReturn?.paymentId
  const [returnLoading, setReturnLoading] = useState(Boolean(returnedOrderId))
  const [returnError, setReturnError] = useState('')
  const [returnStatus, setReturnStatus] = useState(null)
  const [syncVersion, setSyncVersion] = useState(0)
  const isMercadoPago = paymentConfig?.provider === 'mercado_pago'
  const chosenMethod = isMercadoPago ? 'mercado_pago' : paymentMethod

  useEffect(() => {
    const controller = new AbortController()
    getPaymentConfig(cart.companyId, controller.signal)
      .then(setPaymentConfig)
      .catch(cause => {
        if (!controller.signal.aborted) setProviderError(cause.message)
      })
    return () => controller.abort()
  }, [cart.companyId])

  useEffect(() => {
    if (!returnedOrderId || createdAsaasOrder.current === returnedOrderId) return
    const controller = new AbortController()

    async function restoreOrder() {
      const orderId = returnedOrderId
      const paymentId = returnedPaymentId
      try {
        const current = await getOrder(orderId, controller.signal)
        if (controller.signal.aborted) return
        setOrder(current)
        setPaymentInfo(null)
        setPaymentError('')
        setCopyMessage('')
        sessionStorage.setItem('ultimoPedidoId', String(current.orderId))

        if (['pix', 'cartao'].includes(current.paymentMethod) && current.paymentStatus === 'pendente') {
          try {
            const payment = await getAsaasPayment(orderId, controller.signal)
            if (controller.signal.aborted) return
            setNeedsDocument(payment.requiresDocument === true)
            if (payment.status === 'pendente' && (payment.pix || payment.invoiceUrl)) setPaymentInfo(payment)
            if (payment.status !== current.paymentStatus) {
              const refreshed = await getOrder(orderId, controller.signal)
              if (!controller.signal.aborted) setOrder(refreshed)
            }
          } catch (cause) {
            if (controller.signal.aborted) return
            if (cause.status === 401) setLoginAction('restore')
            else setPaymentError(cause.message)
          }
          return
        }

        if (current.paymentMethod === 'mercado_pago' && paymentId && current.paymentStatus !== 'aprovado') {
          const result = await syncMercadoPagoPayment(orderId, paymentId, controller.signal)
          const refreshed = await getOrder(orderId, controller.signal)
          if (!controller.signal.aborted) {
            setOrder(refreshed)
            setReturnStatus(result.paymentStatus)
            if (result.paymentStatus === 'pendente') {
              setPaymentError('O Mercado Pago ainda não confirmou o pagamento.')
            }
          }
        }
      } catch (cause) {
        if (controller.signal.aborted) return
        setReturnError(cause.status === 401 ? 'Entre como cliente para consultar este pedido.' : cause.message)
        if (cause.status === 401) setLoginAction('restore')
      } finally {
        if (!controller.signal.aborted) setReturnLoading(false)
      }
    }

    restoreOrder()
    return () => controller.abort()
  }, [returnedOrderId, returnedPaymentId, syncVersion])
  useEffect(() => {
    if (!storeId) return
    fetch(`/api/estabelecimentos/${storeId}/promocoes`).then(r => r.ok ? r.json() : []).then(data => setPromotions(Array.isArray(data) ? data : [])).catch(() => setPromotions([]))
  }, [storeId])
  const trackingOrderId = order?.orderId
  const trackingFinished = ['aprovado', 'estornado', 'cancelado'].includes(order?.paymentStatus) || isCanceledOrder(order)
  useEffect(() => {
    if (!trackingOrderId || trackingFinished) return
    const controller = new AbortController()
    let pending = false
    const timer = window.setInterval(async () => {
      if (pending) return
      pending = true
      try {
        const refreshed = await getOrder(trackingOrderId, controller.signal)
        if (controller.signal.aborted) return
        setOrder((current) => current?.orderId === refreshed.orderId ? { ...current, ...refreshed } : current)
      } catch { /* Mantém a tela atual se a consulta falhar temporariamente. */ }
      finally { pending = false }
    }, 5000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [trackingOrderId, trackingFinished])
  const selectedPromotion = promotions.find(p => String(p.promotionId) === promotionId)
  const subtotalEstimate = cart.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0)
  const discountEstimate = selectedPromotion ? Math.round(subtotalEstimate * selectedPromotion.discount / 100) : 0
  const minimumPixCents = paymentConfig?.minimumPixCents ?? 0
  const pixBelowMinimum = chosenMethod === 'pix' && subtotalEstimate - discountEstimate < minimumPixCents
  const existingPixBelowMinimum = order?.paymentMethod === 'pix' && order.totalCents < minimumPixCents && !paymentInfo
  const pixMinimumNotice = `O Pix de teste exige um total mínimo de ${formatBRL(minimumPixCents)} após descontos.`

  async function startPayment(orderId, method) {
    if (method === 'mercado_pago') {
      const payment = await createMercadoPagoPayment(orderId)
      if (!payment?.checkoutUrl) throw new Error('O checkout do Mercado Pago não foi disponibilizado.')
      window.location.assign(payment.checkoutUrl)
      return
    }

    const payment = await createAsaasPayment(orderId, method, cpfCnpj)
    setNeedsDocument(false)
    setCopyMessage('')
    setPaymentInfo(payment.status === 'pendente' && (payment.pix || payment.invoiceUrl) ? payment : null)
  }

  const hasPayerDocument = [11, 14].includes(cpfCnpj.replace(/\D/g, '').length)

  const submitOrder = async () => {
    if (!cart.canSubmit || pending || !paymentConfig?.enabled || pixBelowMinimum) return
    if (!hasCustomerSession()) {
      setLoginAction('submit')
      return
    }
    if (!isMercadoPago && !hasPayerDocument) {
      setError('Informe o CPF ou CNPJ de teste e confirme o pedido.')
      return
    }
    const signature = JSON.stringify({ companyId: cart.companyId, paymentMethod: chosenMethod, promotionId: promotionId ? Number(promotionId) : null, items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })) })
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
        paymentMethod: chosenMethod,
        promotionId: promotionId ? Number(promotionId) : null,
      })

      if (!created || !created.orderId || !created.status) {
        throw new Error('Invalid order response')
      }

      sessionStorage.setItem('ultimoPedidoId', String(created.orderId))
      if (chosenMethod !== 'mercado_pago') {
        createdAsaasOrder.current = String(created.orderId)
        window.history.replaceState(window.history.state, '', '#/checkout/asaas/' + created.orderId)
      }
      setOrder({ ...created, paymentMethod: created.paymentMethod || chosenMethod })
      clearCart()
      try {
        await startPayment(created.orderId, chosenMethod)
      } catch (paymentRequestError) {
        if (paymentRequestError.status === 401) setLoginAction('retry')
        else setPaymentError(paymentRequestError.message || 'Pedido criado, mas não foi possível gerar a cobrança. Tente novamente.')
      }
    } catch (requestError) {
      if (requestError.status === 401) setLoginAction('submit')
      else setError(orderErrorMessage(requestError))
    } finally {
      setPending(false)
    }
  }

  const retryPayment = async () => {
    if (!order?.orderId || pending) return
    if (!hasCustomerSession()) {
      setLoginAction('retry')
      return
    }
    setPending(true)
    setPaymentError('')
    try {
      await startPayment(order.orderId, order.paymentMethod || paymentMethod)
    } catch (requestError) {
      if (requestError.status === 401) setLoginAction('retry')
      else setPaymentError(requestError.message || 'Não foi possível gerar a cobrança.')
    } finally { setPending(false) }
  }

  async function copyPixCode() {
    const payload = paymentInfo?.pix?.payload
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      setCopyMessage('Código Pix copiado.')
    } catch {
      pixCodeField.current?.focus()
      pixCodeField.current?.select()
      setCopyMessage('Código selecionado. Use a opção Copiar do seu dispositivo.')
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
        : requestError.message || 'Não foi possível cancelar o pedido. Tente novamente.')
    } finally {
      setPending(false)
    }
  }

  const backToStore = () => onBack(order?.companyId || storeId, false)
  const backToCart = () => onBack(storeId, true)
  const isCanceled = isCanceledOrder(order)
  const canCancel = ['pending', 'awaiting_payment', 'aguardando_pagamento'].includes(String(order?.status).toLowerCase())
  const isMercadoPagoOrder = order?.paymentMethod === 'mercado_pago'
  const checkingPayment = Boolean(returnedPaymentId) && returnStatus !== 'recusado'
  const actionMercadoPago = checkingPayment ? () => {
    setReturnError('')
    setPaymentError('')
    setReturnLoading(true)
    setSyncVersion(version => version + 1)
  } : retryPayment
  const canPay = Boolean(paymentConfig?.enabled)

  async function continueAfterLogin() {
    setLoginAction(null)
    if (loginAction === 'submit') await submitOrder()
    else if (loginAction === 'retry') await retryPayment()
    else {
      setReturnError('')
      setPaymentError('')
      setReturnLoading(true)
      setSyncVersion(version => version + 1)
    }
  }

  if (loginAction) {
    return <Login onCustomerLogin={continueAfterLogin} onCancel={() => setLoginAction(null)} />
  }

  return (
    <main className="checkout">
      <a className="app-brand" href="#/" aria-label="PedeCampus"><BrandLogo /></a>
      {!order && cart.status === 'ready' && <nav className="checkout-progress" aria-label="Etapas do pedido">
        <span className="is-complete"><i>✓</i>Empresa</span><b /><span className="is-complete"><i>✓</i>Cardápio</span><b /><span className="is-current"><i>3</i>Pagamento</span><b /><span><i>4</i>Retirada</span>
      </nav>}
      <header className="checkout__header">
        {!order && <p className="checkout__step">FINALIZAR PEDIDO</p>}
        <h1>{order ? (isCanceled ? 'Pedido cancelado' : order.paymentStatus === 'aprovado' ? 'Pagamento confirmado' : 'Aguardando pagamento') : 'Pagamento'}</h1>
        <p className="checkout__intro">{order ? 'Confira as informações para retirar seu pedido.' : 'Escolha como deseja pagar e confira os dados do seu pedido.'}</p>
      </header>
      {providerError && <p className="checkout__error" role="alert">{providerError}</p>}
      {!paymentConfig && !providerError && <p className="checkout__loading" role="status">Carregando formas de pagamento…</p>}
      {returnError && <p className="checkout__error" role="alert">{returnError}</p>}
      {returnLoading && <p className="checkout__loading" role="status">Verificando o pagamento…</p>}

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

          {isMercadoPagoOrder && canCancel && (
            <section className="checkout__payment checkout__payment--confirmation" aria-live="polite">
              <div>
                <strong>Mercado Pago</strong>
                <p>Finalize o pagamento no Mercado Pago.</p>
                {paymentError && <p className="checkout__error" role="alert">{paymentError}</p>}
                <button type="button" className="checkout__button checkout__button--secondary" disabled={pending || returnLoading} onClick={actionMercadoPago}>
                  {returnLoading ? 'Verificando…' : checkingPayment ? 'Verificar pagamento' : pending ? 'Abrindo checkout…' : 'Abrir Mercado Pago'}
                </button>
              </div>
            </section>
          )}
          {!isMercadoPagoOrder && !isCanceled && canCancel && order.paymentStatus === 'pendente' && <section className="checkout__payment checkout__payment--confirmation" aria-live="polite">
            <span aria-hidden="true">✓</span>
            <div><strong>{order.paymentMethod === 'cartao' ? 'Pagamento com cartão' : 'Pagamento via Pix'}</strong><br />
              {paymentInfo?.pix?.encodedImage ? <div className="asaas-pix-payment">
                <p>QR Code emitido pelo Asaas Sandbox para este pedido de teste.</p>
                <img className="asaas-pix-qr" src={`data:image/png;base64,${paymentInfo.pix.encodedImage}`} alt="QR Code Pix para pagamento" />
                <label htmlFor="asaas-pix-copy">Pix Copia e Cola</label>
                <textarea id="asaas-pix-copy" ref={pixCodeField} readOnly value={paymentInfo.pix.payload} rows={3} />
                <button type="button" className="checkout__button checkout__button--secondary" onClick={copyPixCode}>Copiar código Pix</button>
                {copyMessage && <p role="status">{copyMessage}</p>}
                <small>Esta tela consulta automaticamente o status do pagamento. Após a confirmação, o código de retirada será exibido.</small>
              </div> : order.paymentMethod === 'cartao' && paymentInfo?.invoiceUrl ? <div className="asaas-card-payment">
                <p>Use um cartão de teste na página do Asaas Sandbox.</p>
                <a className="checkout__button" href={paymentInfo.invoiceUrl} target="_blank" rel="noreferrer">Abrir cartão de teste</a>
              </div> : <p>{pending || returnLoading ? 'Buscando os dados do pagamento.' : 'Pedido registrado. Consulte a cobrança para continuar.'}</p>}
              {existingPixBelowMinimum && <p className="checkout__error" role="alert">{pixMinimumNotice} Cancele este pedido e volte à loja para ajustar os itens.</p>}
              {!existingPixBelowMinimum && paymentError && <p className="checkout__error" role="alert">{paymentError}</p>}
              {!existingPixBelowMinimum && !paymentInfo && !returnLoading && !pending && needsDocument && (
                <label className="asaas-cpf-field">
                  CPF ou CNPJ de teste
                  <input type="text" inputMode="numeric" autoComplete="off" maxLength={18}
                    value={cpfCnpj} onChange={event => setCpfCnpj(event.target.value)} disabled={pending} />
                </label>
              )}
              {!existingPixBelowMinimum && !paymentInfo && <button type="button" className="checkout__button checkout__button--secondary" disabled={pending || returnLoading || (needsDocument && ![11, 14].includes(cpfCnpj.replace(/\D/g, '').length))} onClick={retryPayment}>{pending || returnLoading ? 'Buscando cobrança…' : order.paymentMethod === 'pix' ? 'Consultar QR Code Pix' : 'Consultar pagamento com cartão'}</button>}
            </div>
          </section>}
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
              window.location.hash = '/acompanhar-pedido/' + order.orderId
            }}
          >Acompanhar pedido</button>
        </section>
      ) : returnedOrderId ? (
        <section className="checkout__empty">
          {returnError && !hasCustomerSession() && <button type="button" className="checkout__button" onClick={() => setLoginAction('restore')}>Entrar como cliente</button>}
          <a className="checkout__button checkout__button--secondary" href="#/pedidos">Ver meus pedidos</a>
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
            {isMercadoPago ? (
              <div className="checkout__payment-hint"><span>Mercado Pago</span><span>{paymentConfig.testMode
                ? 'Simule Pix ou cartão na página de teste do Mercado Pago, sem cobrança real.'
                : 'Escolha Pix ou cartão na página do Mercado Pago.'}</span></div>
            ) : paymentConfig?.enabled && <>
            <div className="checkout__payment-options" role="radiogroup" aria-labelledby="payment-title">
              <label className={`checkout__payment-option${paymentMethod === 'pix' ? ' is-selected' : ''}`}>
                <input className="checkout__payment-input" type="radio" name="payment-method" value="pix"
                  checked={paymentMethod === 'pix'} disabled={pending} onChange={(event) => setPaymentMethod(event.target.value)} />
                <span className="checkout__method-icon">P</span><span className="checkout__method-copy"><strong>Pix</strong><small>Transferência via Pix</small></span><span className="checkout__radio" aria-hidden="true">{paymentMethod === 'pix' ? '✓' : ''}</span>
              </label>
              <label className={`checkout__payment-option${paymentMethod === 'cartao' ? ' is-selected' : ''}`}>
                <input className="checkout__payment-input" type="radio" name="payment-method" value="cartao"
                  checked={paymentMethod === 'cartao'} disabled={pending} onChange={(event) => setPaymentMethod(event.target.value)} />
                <span className="checkout__method-icon">C</span><span className="checkout__method-copy"><strong>Cartão</strong><small>Crédito</small></span><span className="checkout__radio" aria-hidden="true">{paymentMethod === 'cartao' ? '✓' : ''}</span>
              </label>
            </div>
            <div className="asaas-cpf-field">
              <p className="checkout__payment-hint"><strong>Asaas Sandbox — ambiente de demonstração</strong><br />Pix e cartão são testes e não geram cobrança real.</p>
              <label htmlFor="asaas-cpf-cnpj">CPF ou CNPJ do pagador</label>
              <input id="asaas-cpf-cnpj" type="text" inputMode="numeric" autoComplete="off" maxLength={18} placeholder="Digite somente números ou com pontuação" value={cpfCnpj} disabled={pending} onChange={(event) => setCpfCnpj(event.target.value)} />
              <small>Use um CPF/CNPJ de teste aceito pelo ambiente Sandbox. Nenhuma cobrança real será feita.</small>
            </div>
            <p className="checkout__payment-hint"><span className="checkout__method-icon" aria-hidden="true">{paymentMethod === 'pix' ? 'P' : 'C'}</span><span>{paymentMethod === 'pix' ? 'Gere o QR Code e o código Pix Copia e Cola pelo Asaas.' : 'Ao confirmar, você será direcionado ao ambiente seguro do Asaas para cadastrar o cartão e pagar.'}</span></p>
            </>}
            {paymentConfig && !paymentConfig.enabled && <p className="checkout__error" role="alert">Pagamento indisponível. A loja ainda precisa configurar o provedor.</p>}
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
            {pixBelowMinimum && <p className="checkout__error" role="status">{pixMinimumNotice} Adicione itens ou ajuste a promoção.</p>}
            {error && !pixBelowMinimum && <p className="checkout__error" role="alert">{error}</p>}
            <div className="checkout__actions"><button type="button" className="checkout__button checkout__button--secondary" onClick={backToCart}>Voltar ao carrinho</button><button type="button" className="checkout__button" disabled={!cart.canSubmit || pending || !canPay || pixBelowMinimum} onClick={submitOrder}>{pending ? 'Confirmando…' : isMercadoPago ? 'Ir para o Mercado Pago' : 'Confirmar pedido'}</button></div>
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
