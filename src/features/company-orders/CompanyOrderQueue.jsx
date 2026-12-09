import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getCompanyNotifications,
  getCompanyOrderHistory,
  getCompanyOrders,
  markCompanyNotificationRead,
  updateCompanyOrderStatus,
} from './companyOrdersApi.js'
import {
  companyQueueErrorMessage,
  companyStatusLabel,
  getItemName,
  getItemQuantity,
  getNextPreparationStatus,
  getNotificationDate,
  getNotificationId,
  getNotificationMessage,
  getNotificationTitle,
  getOrderDate,
  getOrderId,
  getOrderItems,
  getOrderStatus,
  getOrderTotal,
  isNotificationRead,
} from './companyOrdersModel.js'
import './company-orders.css'

const REFRESH_INTERVAL_MS = 10000
const PREPARATION_ACTION = { em_preparo: 'Iniciar preparo', pronto: 'Marcar como pronto', concluido: 'Confirmar retirada' }
const PAGE_SIZE = 30
const MAX_OFFSET = 100000

async function fetchLoadedPages(loadPage, pageCount, signal) {
  const items = []
  let pages = 0
  let hasMore = false

  for (let page = 0; page < pageCount; page += 1) {
    const offset = page * PAGE_SIZE
    const batch = await loadPage({ signal, limit: PAGE_SIZE, offset })
    if (signal?.aborted) return { items, pages, hasMore }
    items.push(...batch)
    pages += 1
    if (batch.length < PAGE_SIZE) return { items, pages, hasMore: false }
    hasMore = offset + PAGE_SIZE <= MAX_OFFSET
  }

  return { items, pages, hasMore }
}

function CompanyOrderQueue() {
  const [orders, setOrders] = useState([])
  const [notifications, setNotifications] = useState([])
  const [history, setHistory] = useState([])
  const [activeView, setActiveView] = useState('queue')
  const [loading, setLoading] = useState(true)
  const [loadedOnce, setLoadedOnce] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pendingAction, setPendingAction] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [pageState, setPageState] = useState({ orders: false, notifications: false, history: false })
  const [loadingMore, setLoadingMore] = useState('')
  const pageCountsRef = useRef({ orders: 1, notifications: 1, history: 1 })
  const pageVersionRef = useRef(0)

  const refresh = useCallback(async (signal) => {
    const pageVersion = pageVersionRef.current
    const [nextOrders, nextNotifications, nextHistory] = await Promise.all([
      fetchLoadedPages(getCompanyOrders, pageCountsRef.current.orders, signal),
      fetchLoadedPages(getCompanyNotifications, pageCountsRef.current.notifications, signal),
      fetchLoadedPages(getCompanyOrderHistory, pageCountsRef.current.history, signal),
    ])
    if (!signal?.aborted && pageVersionRef.current === pageVersion) {
      setOrders(nextOrders.items)
      setNotifications(nextNotifications.items)
      setHistory(nextHistory.items)
      pageCountsRef.current = {
        orders: Math.max(1, nextOrders.pages),
        notifications: Math.max(1, nextNotifications.pages),
        history: Math.max(1, nextHistory.pages),
      }
      setPageState({ orders: nextOrders.hasMore, notifications: nextNotifications.hasMore, history: nextHistory.hasMore })
      setError('')
      setLoadedOnce(true)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let timeoutId

    const poll = async () => {
      setLoading(true)
      try {
        await refresh(controller.signal)
      } catch (requestError) {
        if (!controller.signal.aborted) setError(companyQueueErrorMessage(requestError))
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
          timeoutId = window.setTimeout(poll, REFRESH_INTERVAL_MS)
        }
      }
    }

    poll()
    return () => {
      controller.abort()
      window.clearTimeout(timeoutId)
    }
  }, [refresh, refreshVersion])

  const loadMore = async (listName) => {
    if (loadingMore || !pageState[listName]) return
    const offset = pageCountsRef.current[listName] * PAGE_SIZE
    if (offset > MAX_OFFSET) {
      setPageState((current) => ({ ...current, [listName]: false }))
      return
    }

    const loaders = { orders: getCompanyOrders, notifications: getCompanyNotifications, history: getCompanyOrderHistory }
    const setters = { orders: setOrders, notifications: setNotifications, history: setHistory }
    setLoadingMore(listName)
    setActionError('')
    try {
      const batch = await loaders[listName]({ limit: PAGE_SIZE, offset })
      if (batch.length) {
        setters[listName]((current) => [...current, ...batch])
        pageCountsRef.current[listName] += 1
        pageVersionRef.current += 1
      }
      setPageState((current) => ({ ...current, [listName]: batch.length === PAGE_SIZE && offset + PAGE_SIZE <= MAX_OFFSET }))
    } catch (requestError) {
      setActionError(companyQueueErrorMessage(requestError))
    } finally {
      setLoadingMore('')
    }
  }

  const runAction = async (actionKey, action) => {
    if (pendingAction) return
    setPendingAction(actionKey)
    setActionError('')
    try {
      await action()
      setRefreshVersion((version) => version + 1)
    } catch (requestError) {
      setActionError(companyQueueErrorMessage(requestError))
    } finally {
      setPendingAction('')
    }
  }

  const advanceOrder = (order) => {
    const orderId = getOrderId(order)
    const nextStatus = getNextPreparationStatus(getOrderStatus(order))
    if (!orderId || !nextStatus) return
    runAction(`order-${orderId}`, () => updateCompanyOrderStatus(orderId, nextStatus))
  }

  const readNotification = (notification) => {
    const notificationId = getNotificationId(notification)
    if (!notificationId || isNotificationRead(notification)) return
    runAction(`notification-${notificationId}`, () => markCompanyNotificationRead(notificationId))
  }

  const unreadCount = notifications.filter((notification) => !isNotificationRead(notification)).length

  return (
    <main className="company-orders" aria-labelledby="company-orders-title">
      <header className="company-orders__header">
        <div>
          <p className="company-orders__eyebrow">Painel do estabelecimento</p>
          <h1 id="company-orders-title">Pedidos da empresa</h1>
          <p className="company-orders__intro">Acompanhe novos pedidos, prepare os itens e consulte o histórico.</p>
        </div>
        <button type="button" className="company-orders__refresh" onClick={() => setRefreshVersion((version) => version + 1)} disabled={loading}>
          Atualizar fila
        </button>
      </header>

      <nav className="company-orders__tabs" aria-label="Seções dos pedidos">
        <button type="button" aria-pressed={activeView === 'queue'} className={activeView === 'queue' ? 'is-active' : ''} onClick={() => setActiveView('queue')}>
          Fila <span className="company-orders__tab-count">{orders.length}</span>
        </button>
        <button type="button" aria-pressed={activeView === 'notifications'} className={activeView === 'notifications' ? 'is-active' : ''} onClick={() => setActiveView('notifications')}>
          Notificações <span className="company-orders__tab-count">{unreadCount}</span>
        </button>
        <button type="button" aria-pressed={activeView === 'history'} className={activeView === 'history' ? 'is-active' : ''} onClick={() => setActiveView('history')}>
          Histórico <span className="company-orders__tab-count">{history.length}</span>
        </button>
      </nav>

      {error && <p className="company-orders__alert" role="alert">{error}</p>}
      {actionError && <p className="company-orders__alert" role="alert">{actionError}</p>}
      {loading && !loadedOnce ? <p className="company-orders__state" role="status">Carregando pedidos da empresa…</p> : (
        <section className="company-orders__content" aria-busy={loading}>
          {activeView === 'queue' && <>
            <div className="company-orders__section-heading">
              <div><h2>Fila de preparo</h2><p>Atualização automática a cada 10 segundos.</p></div>
            </div>
            {orders.length ? <ul className="company-orders__list">{orders.map((order) => {
              const orderId = getOrderId(order)
              const status = getOrderStatus(order)
              const nextStatus = getNextPreparationStatus(status)
              const actionKey = `order-${orderId}`
              return <li key={orderId} className="company-orders__card">
                <article>
                  <header className="company-orders__card-header">
                    <div><p className="company-orders__card-kicker">Pedido #{orderId}</p><h3>{order?.pickupCode ?? order?.codigoRetirada ?? order?.codigo_retirada ?? (status === 'estornado' ? 'Código indisponível' : 'Código após confirmação')}</h3></div>
                    <span className={`company-orders__status company-orders__status--${status}`}>{companyStatusLabel(status)}</span>
                  </header>
                  <p className="company-orders__time">Registrado em {getOrderDate(order)}</p>
                  <ul className="company-orders__items" aria-label={`Itens do pedido ${orderId}`}>
                    {getOrderItems(order).map((item, index) => <li key={`${orderId}-${item.productId ?? item.id_produto ?? index}`}><span>{getItemName(item)}</span><strong>× {getItemQuantity(item)}</strong></li>)}
                  </ul>
                  <footer className="company-orders__card-footer">
                    <span>Total <strong>{getOrderTotal(order)}</strong></span>
                    {nextStatus && <button type="button" className="company-orders__action" disabled={pendingAction === actionKey || Boolean(pendingAction)} onClick={() => advanceOrder(order)}>
                      {pendingAction === actionKey ? 'Salvando…' : PREPARATION_ACTION[nextStatus]}
                    </button>}
                  </footer>
                </article>
              </li>
            })}</ul> : <div className="company-orders__empty"><h3>Nenhum pedido na fila</h3><p>Os pedidos aparecem aqui assim que são registrados.</p></div>}
            {pageState.orders && <div className="company-orders__load-more"><button type="button" className="company-orders__refresh" disabled={Boolean(loadingMore)} onClick={() => loadMore('orders')}>{loadingMore === 'orders' ? 'Carregando…' : 'Carregar mais pedidos'}</button></div>}
          </>}

          {activeView === 'notifications' && <>
            <div className="company-orders__section-heading"><div><h2>Notificações</h2><p>Novos pedidos ficam registrados nesta caixa.</p></div></div>
            {notifications.length ? <ul className="company-orders__notifications">{notifications.map((notification, index) => {
              const notificationId = getNotificationId(notification)
              const read = isNotificationRead(notification)
              const actionKey = `notification-${notificationId}`
              return <li key={notificationId ?? index} className={`company-orders__notification${read ? '' : ' is-unread'}`}>
                <div><h3>{getNotificationTitle(notification)}</h3><p>{getNotificationMessage(notification)}</p><time>{getNotificationDate(notification)}</time></div>
                {!read && <button type="button" className="company-orders__text-action" disabled={Boolean(pendingAction)} onClick={() => readNotification(notification)}>{pendingAction === actionKey ? 'Salvando…' : 'Marcar como lida'}</button>}
              </li>
            })}</ul> : <div className="company-orders__empty"><h3>Sem notificações</h3><p>Você verá aqui um aviso quando um novo pedido chegar.</p></div>}
            {pageState.notifications && <div className="company-orders__load-more"><button type="button" className="company-orders__refresh" disabled={Boolean(loadingMore)} onClick={() => loadMore('notifications')}>{loadingMore === 'notifications' ? 'Carregando…' : 'Carregar mais notificações'}</button></div>}
          </>}

          {activeView === 'history' && <>
              <div className="company-orders__section-heading"><div><h2>Histórico de status</h2><p>Cada mudança de estado permanece registrada.</p></div></div>
            {history.length ? <ul className="company-orders__history">{history.map((entry, index) => {
              const orderId = getOrderId(entry) ?? entry?.pedidoId ?? entry?.pedido_id ?? entry?.orderId
              const status = getOrderStatus(entry)
              return <li key={entry?.historyId ?? `${orderId ?? 'history'}-${entry?.changedAt ?? entry?.data_hora ?? index}`}>
                <span className="company-orders__history-mark" aria-hidden="true">✓</span>
                <div><h3>Pedido #{orderId ?? '—'} · {entry?.pickupCode ?? entry?.codigoRetirada ?? entry?.codigo_retirada ?? 'Código após confirmação'}</h3><p>{companyStatusLabel(entry?.newStatus ?? entry?.statusNovo ?? entry?.status_novo ?? status)} · {getOrderDate(entry)}</p></div>
              </li>
            })}</ul> : <div className="company-orders__empty"><h3>O histórico está vazio</h3><p>As atualizações e retiradas ficarão registradas aqui.</p></div>}
            {pageState.history && <div className="company-orders__load-more"><button type="button" className="company-orders__refresh" disabled={Boolean(loadingMore)} onClick={() => loadMore('history')}>{loadingMore === 'history' ? 'Carregando…' : 'Carregar mais registros'}</button></div>}
          </>}
        </section>
      )}
      <p className="company-orders__auth-note">Seus pedidos e atualizações aparecem automaticamente neste painel.</p>
    </main>
  )
}

export default CompanyOrderQueue
