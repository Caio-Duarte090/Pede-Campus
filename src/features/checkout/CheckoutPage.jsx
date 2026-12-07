
import { useRef, useState } from 'react'
import { useCart } from '../cart/useCart.js'
import {
  cancelOrder,
  createAsaasPayment,
  createOrder,
} from './checkoutApi.js'
import {
  calculateDiscountCents,
  formatBRL,
  makeOrderPayload,
  orderErrorMessage,
  reviewCart,
} from './checkoutModel.js'
import CheckoutSummary from './CheckoutSummary.jsx'
import './checkout.css'

function CheckoutPage({ onBack }) {
  const { items, clearCart, selectedPromotion } = useCart()
  const cart = reviewCart(items)

  const [storeId] = useState(cart.companyId)
  const [order, setOrder] = useState(null)
  const [payment, setPayment] = useState(null)
  const [pending, setPending] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('pix')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [error, setError] = useState('')
  const [cancelPrompt, setCancelPrompt] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [draftSignature, setDraftSignature] = useState('')

  const idempotencyRef = useRef({ signature: '', key: '' })
  const draftOrderRef = useRef(null)
  const actionLockRef = useRef(false)

  const discountCents = selectedPromotion
    ? calculateDiscountCents(cart.totalCents || 0, selectedPromotion.discount)
    : 0

  const finalTotalCents = Math.max(0, (cart.totalCents || 0) - discountCents)

  const promotionId = selectedPromotion?.promotionId ?? null
  const orderSignature = JSON.stringify({
    companyId: cart.companyId,
    promotionId,
    items: cart.items.map(({ productId, quantity }) => ({
      productId,
      quantity,
    })),
  })

  const submitOrder = async () => {
    if (!cart.canSubmit || pending || actionLockRef.current) return

    const documentDigits = cpfCnpj.replace(/\D/g, '')

    if (![11, 14].includes(documentDigits.length)) {
      setError('Informe um CPF ou CNPJ com 11 ou 14 números.')
      return
    }

    const signature = orderSignature

    if (idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = {
        signature,
        key: globalThis.crypto?.randomUUID?.() || '',
      }

      draftOrderRef.current = null
      setDraftSignature('')
    }

    if (!idempotencyRef.current.key) {
      setError('Este navegador não conseguiu preparar o envio seguro. Atualize a página e tente novamente.')
      return
    }

    // State updates are asynchronous; this ref closes the double-click race.
    actionLockRef.current = true

    setPending(true)
    setError('')

    try {
      let created
      let selectedMethod = paymentMethod

      // Se o pedido já foi criado, reutilizamos o mesmo pedido.
      // Isso evita criar pedidos duplicados quando houver erro no pagamento.
      if (draftOrderRef.current?.signature === signature) {
        created = draftOrderRef.current.order
        selectedMethod = draftOrderRef.current.paymentMethod
        setPaymentMethod(selectedMethod)
      } else {
        created = await createOrder({
          ...makeOrderPayload(
            cart,
            idempotencyRef.current.key,
            promotionId,
          ),
          paymentMethod: selectedMethod,
        })

        if (!created || !created.orderId || !created.status) {
          throw new Error('Não foi possível registrar o pedido.')
        }

        draftOrderRef.current = {
          signature,
          order: created,
          paymentMethod: selectedMethod,
        }
        setDraftSignature(signature)
      }

      try {
        sessionStorage.setItem('ultimoPedidoId', String(created.orderId))
      } catch {
        // The last-order hint is optional and must not block payment creation.
        console.warn('Não foi possível salvar o último pedido nesta sessão.')
      }

      // Solicita a cobrança ao Asaas.
      const paymentResult = await createAsaasPayment(
        created.orderId,
        selectedMethod,
        documentDigits,
      )

      if (!paymentResult) {
        throw new Error('O provedor não retornou os dados do pagamento.')
      }

      setPayment(paymentResult)
      setOrder({
        ...created,
        paymentMethod: selectedMethod,
        status: 'aguardando_pagamento',
      })

      // Salva o pedido no histórico local como aguardando pagamento.
      try {
        const savedOrders = JSON.parse(
          localStorage.getItem('pedeCampusPedidos') || '[]',
        )

        const orderHistory = Array.isArray(savedOrders) ? savedOrders : []

        localStorage.setItem(
          'pedeCampusPedidos',
          JSON.stringify([
            {
              ...created,
              companyName:
                created.companyName ||
                cart.items[0]?.companyName ||
                'Estabelecimento',
              paymentMethod: selectedMethod,
              status: 'aguardando_pagamento',
              createdAt: new Date().toISOString(),
            },
            ...orderHistory.filter(
              (item) => String(item.orderId) !== String(created.orderId),
            ),
          ]),
        )
      } catch {
        console.warn('Não foi possível salvar o histórico local do pedido.')
      }

      clearCart()
    } catch (requestError) {
      setError(
        requestError?.message ||
        orderErrorMessage(requestError),
      )
    } finally {
      actionLockRef.current = false
      setPending(false)
    }
  }

  const confirmCancel = async () => {
    if (!order?.orderId || pending || actionLockRef.current) return

    actionLockRef.current = true
    setPending(true)
    setCancelError('')

    try {
      const canceled = await cancelOrder(order.orderId)
      setOrder((current) => ({ ...current, ...canceled }))
      setCancelPrompt(false)
    } catch (requestError) {
      setCancelError(
        requestError?.status === 401
          ? 'Entre na sua conta para cancelar este pedido.'
          : 'Não foi possível cancelar o pedido. Tente novamente.',
      )
    } finally {
      actionLockRef.current = false
      setPending(false)
    }
  }

  const backToStore = () => onBack(storeId, false)
  const backToCart = () => onBack(storeId, true)

  const isCanceled =
    order?.status === 'canceled' ||
    order?.status === 'cancelled' ||
    order?.status === 'cancelado'

  const canCancel = [
    'pending',
    'awaiting_payment',
    'aguardando_pagamento',
  ].includes(String(order?.status).toLowerCase())

  const pixImage = payment?.pix?.encodedImage
    ? payment.pix.encodedImage.startsWith('data:')
      ? payment.pix.encodedImage
      : `data:image/png;base64,${payment.pix.encodedImage}`
    : null

  return (
    <main className="checkout">
      {!order && cart.status === 'ready' && (
        <nav className="checkout-progress" aria-label="Etapas do pedido">
          <span className="is-complete"><i>✓</i>Empresa</span>
          <b />
          <span className="is-complete"><i>✓</i>Cardápio</span>
          <b />
          <span className="is-current"><i>3</i>Pagamento</span>
          <b />
          <span><i>4</i>Retirada</span>
        </nav>
      )}

      <header className="checkout__header">
        {!order && <p className="checkout__step">FINALIZAR PEDIDO</p>}

        <h1>
          {order
            ? isCanceled
              ? 'Pedido cancelado'
              : 'Pedido aguardando pagamento'
            : 'Pagamento'}
        </h1>

        <p className="checkout__intro">
          {order
            ? isCanceled
              ? 'Este pedido foi cancelado.'
              : 'Finalize o pagamento para confirmar seu pedido.'
            : 'Escolha como deseja pagar e confira os dados do seu pedido.'}
        </p>
      </header>

      {order ? (
        <section className="checkout__confirmation" aria-live="polite">
          <span
            className={`checkout__confirmation-icon${isCanceled ? ' is-canceled' : ''}`}
            aria-hidden="true"
          >
            {isCanceled ? '×' : '…'}
          </span>

          <p className="checkout__label">
            {isCanceled ? 'Status' : 'Pagamento'}
          </p>

          <h2>
            {isCanceled ? 'Cancelado' : 'Aguardando confirmação'}
          </h2>

          <dl className="checkout__order-details">
            <div>
              <dt>Status</dt>
              <dd>{order.status}</dd>
            </div>

            <div>
              <dt>Total do pedido</dt>
              <dd>{formatBRL(order.totalCents ?? finalTotalCents)}</dd>
            </div>

            <div>
              <dt>Local de retirada</dt>
              <dd>
                {order.pickupLocation ||
                  order.companyName ||
                  'Consulte o estabelecimento'}
              </dd>
            </div>
          </dl>

          {!isCanceled && (
            <>
              {paymentMethod === 'pix' && payment?.pix && (
                <div className="asaas-pix-payment">
                  <h3>Pagamento via Pix</h3>

                  <p>Escaneie o QR Code abaixo para pagar:</p>

                  {pixImage && (
                    <img
                      className="asaas-pix-qr"
                      src={pixImage}
                      alt="QR Code para pagamento Pix"
                    />
                  )}

                  {payment.pix.payload && (
                    <div>
                      <label htmlFor="asaas-pix-payload">
                        Pix copia e cola
                      </label>

                      <textarea
                        id="asaas-pix-payload"
                        readOnly
                        rows={4}
                        value={payment.pix.payload}
                      />
                    </div>
                  )}

                  {payment.pix.expirationDate && (
                    <p>
                      <small>
                        Validade do Pix: {payment.pix.expirationDate}
                      </small>
                    </p>
                  )}
                </div>
              )}

              {paymentMethod === 'cartao' && payment?.invoiceUrl && (
                <div className="asaas-card-payment">
                  <h3>Pagamento com cartão de crédito</h3>

                  <p>
                    Continue para a página segura do Asaas para realizar
                    o pagamento.
                  </p>

                  <a
                    href={payment.invoiceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Pagar com cartão
                  </a>
                </div>
              )}

              <p className="checkout__payment checkout__payment--confirmation">
                <span aria-hidden="true">⏳</span>
                <span>
                  <strong>
                    {paymentMethod === 'cartao'
                      ? 'Cartão de crédito'
                      : 'Pix'}
                  </strong>
                  <br />
                  O pedido será confirmado após a aprovação do pagamento.
                  O código de retirada será disponibilizado depois dessa
                  confirmação.
                </span>
              </p>
            </>
          )}

          {!isCanceled && canCancel && (
            <div className="checkout__cancel-area">
              {cancelPrompt ? (
                <div
                  className="checkout__cancel-confirm"
                  role="group"
                  aria-label="Confirmar cancelamento"
                >
                  <p>
                    Deseja cancelar este pedido? O estoque será restaurado.
                  </p>

                  <button
                    type="button"
                    className="checkout__button checkout__button--danger"
                    disabled={pending}
                    onClick={confirmCancel}
                  >
                    {pending ? 'Cancelando…' : 'Sim, cancelar pedido'}
                  </button>

                  <button
                    type="button"
                    className="checkout__text-button"
                    disabled={pending}
                    onClick={() => setCancelPrompt(false)}
                  >
                    Manter pedido
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="checkout__text-button"
                  disabled={pending}
                  onClick={() => setCancelPrompt(true)}
                >
                  Cancelar pedido
                </button>
              )}

              {cancelError && (
                <p className="checkout__error" role="alert">
                  {cancelError}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            className="checkout__button checkout__button--secondary"
            onClick={backToStore}
          >
            Voltar à loja
          </button>

          <button
            type="button"
            className="checkout__button"
            onClick={() => {
              window.location.hash = '#/pedidos'
            }}
          >
            Acompanhar pedido
          </button>
        </section>
      ) : cart.status === 'empty' ? (
        <section className="checkout__empty" role="status">
          <h2>Seu carrinho está vazio</h2>
          <p>Adicione itens antes de finalizar o pedido.</p>

          <button
            className="checkout__button checkout__button--secondary"
            onClick={backToStore}
            type="button"
          >
            Voltar à loja
          </button>
        </section>
      ) : cart.status !== 'ready' ? (
        <section className="checkout__empty">
          <p className="checkout__error" role="alert">
            {cart.message || 'Os dados do carrinho precisam ser revisados.'}
          </p>

          <button
            className="checkout__button checkout__button--secondary"
            onClick={backToCart}
            type="button"
          >
            Voltar ao carrinho
          </button>
        </section>
      ) : (
        <div className="checkout__layout">
          <section
            className="checkout__payment-card"
            aria-labelledby="payment-title"
          >
            <p className="checkout__label">FORMA DE PAGAMENTO</p>
            <h2 id="payment-title">Como você quer pagar?</h2>

            <div
              className="checkout__payment-options"
              role="radiogroup"
              aria-labelledby="payment-title"
            >
              <label
                className={`checkout__payment-option${paymentMethod === 'pix' ? ' is-selected' : ''}`}
              >
                <input
                  className="checkout__payment-input"
                  type="radio"
                  name="payment-method"
                  value="pix"
                  checked={paymentMethod === 'pix'}
                  disabled={pending || draftSignature === orderSignature}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                />

                <span className="checkout__method-icon">P</span>

                <span className="checkout__method-copy">
                  <strong>Pix</strong>
                  <small>Transferência via Pix</small>
                </span>

                <span className="checkout__radio" aria-hidden="true">
                  {paymentMethod === 'pix' ? '✓' : ''}
                </span>
              </label>

              <label
                className={`checkout__payment-option${paymentMethod === 'cartao' ? ' is-selected' : ''}`}
              >
                <input
                  className="checkout__payment-input"
                  type="radio"
                  name="payment-method"
                  value="cartao"
                  checked={paymentMethod === 'cartao'}
                  disabled={pending || draftSignature === orderSignature}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                />

                <span className="checkout__method-icon">C</span>

                <span className="checkout__method-copy">
                  <strong>Cartão de crédito</strong>
                  <small>Pagamento pela página segura do Asaas</small>
                </span>

                <span className="checkout__radio" aria-hidden="true">
                  {paymentMethod === 'cartao' ? '✓' : ''}
                </span>
              </label>
            </div>

            <div className="asaas-cpf-field">
              <label htmlFor="asaas-cpf">
                CPF ou CNPJ do responsável pelo pagamento
              </label>

              <input
                id="asaas-cpf"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={14}
                placeholder="Digite somente os números"
                value={cpfCnpj}
                disabled={pending}
                onChange={(event) => {
                  setCpfCnpj(
                    event.target.value.replace(/\D/g, '').slice(0, 14),
                  )
                }}
              />

              <small>
                Informe o documento do pagador para gerar a cobrança.
              </small>
            </div>

            <p className="checkout__payment-hint">
              <span className="checkout__method-icon" aria-hidden="true">
                {paymentMethod === 'pix' ? 'P' : 'C'}
              </span>

              <span>
                {paymentMethod === 'pix'
                  ? 'Após confirmar o pedido, o Asaas irá gerar o QR Code e o código Pix para pagamento.'
                  : 'Após confirmar o pedido, você receberá um link seguro do Asaas para pagar com cartão de crédito.'}
              </span>
            </p>
          </section>

          <section
            className="checkout__review checkout__review--summary"
            aria-labelledby="checkout-items-title"
          >
            <div className="checkout__section-heading">
              <div>
                <p className="checkout__label">RESUMO</p>
                <h2 id="checkout-items-title">Seu pedido</h2>
              </div>

              <span className="checkout__count">
                {cart.items.length} {cart.items.length === 1 ? 'item' : 'itens'}
              </span>
            </div>

            <CheckoutSummary
              cart={cart}
              selectedPromotion={selectedPromotion}
            />

            <ul className="checkout__items">
              {cart.items.map((item) => (
                <li key={item.productId} className="checkout__item">
                  <div className="checkout__item-main">
                    <h3>{item.name}</h3>
                    <p>{formatBRL(item.unitPriceCents)} cada</p>
                  </div>

                  <span className="checkout__quantity">
                    Qtd. {item.quantity}
                  </span>

                  <strong className="checkout__subtotal">
                    {formatBRL(item.unitPriceCents * item.quantity)}
                  </strong>
                </li>
              ))}
            </ul>

            {error && (
              <p className="checkout__error" role="alert">
                {error}
              </p>
            )}

            <div className="checkout__actions">
              <button
                type="button"
                className="checkout__button checkout__button--secondary"
                onClick={backToCart}
              >
                Voltar ao carrinho
              </button>

              <button
                type="button"
                className="checkout__button"
                disabled={!cart.canSubmit || pending}
                onClick={submitOrder}
              >
                {pending ? 'Processando pagamento…' : 'Confirmar pedido e pagar'}
              </button>
            </div>

            {pending && (
              <p className="checkout__loading" role="status">
                Registrando pedido e solicitando pagamento ao Asaas…
              </p>
            )}

            <p className="checkout__secure-note">
              O servidor valida novamente o preço, o estoque e a promoção
              antes de registrar o pedido.
            </p>
          </section>
        </div>
      )}

      <nav className="checkout-bottom-nav" aria-label="Navegação do aplicativo">
        <span><i aria-hidden="true">⌂</i>Início</span>
        <span><i aria-hidden="true">♧</i>Selos</span>
        <span><i aria-hidden="true">◧</i>Pedidos</span>
        <span><i aria-hidden="true">♙</i>Perfil</span>
      </nav>
    </main>
  )
}

export default CheckoutPage
