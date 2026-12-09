import { useCallback, useEffect, useState } from 'react'
import { WireframeLayout, Icon } from '../establishments/Wireframe.jsx'
import { useCart } from '../cart/useCart.js'
import { getCustomerOrders, getLoyalty, redeemLoyalty, getCustomerProfile, updateCustomerProfile } from './customerApi.js'
import './customer-pages.css'

const ORDER_PAGE_SIZE = 30
const REFRESH_MS = 10000
const REDEMPTION_KEYS = 'pedeCampusResgatesPendentes'

function usePolling(load, dependenciesKey = 0) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let timer
    async function refresh() {
      try {
        const result = await load(controller.signal)
        if (!controller.signal.aborted) {
          setData(result)
          setError('')
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause.message)
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, REFRESH_MS)
      }
    }
    refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [load, dependenciesKey])

  return { data, error, loading: data === null && !error }
}

function useOrders(pages = 1) {
  const load = useCallback(async (signal) => {
    const summary = await getCustomerOrders({ limit: ORDER_PAGE_SIZE, signal })
    const orders = new Map(summary.orders.map(order => [order.orderId, order]))
    for (let page = 1; page < pages && page * ORDER_PAGE_SIZE < summary.total; page += 1) {
      const next = await getCustomerOrders({
        limit: ORDER_PAGE_SIZE, offset: page * ORDER_PAGE_SIZE, signal,
      })
      for (const order of next.orders) orders.set(order.orderId, order)
    }
    return { ...summary, orders: [...orders.values()] }
  }, [pages])
  const { data, ...state } = usePolling(load)
  return { orders: [], total: 0, completed: 0, ...data, ...state }
}

function statusLabel(order) {
  if (order.status === 'cancelado' || order.preparationStatus === 'cancelado') return 'Cancelado'
  if (order.paymentStatus === 'estornado') return 'Pagamento estornado'
  if (order.status === 'concluido') return 'Concluído'
  if (order.paymentStatus === 'vencido') return 'Pagamento vencido'
  if (order.paymentStatus === 'cancelado') return 'Pagamento cancelado'
  if (order.paymentStatus !== 'aprovado') return 'Aguardando pagamento'
  return ({ recebido: 'Recebido', em_preparo: 'Em preparo', pronto: 'Pronto para retirada', concluido: 'Concluído' })[order.preparationStatus] || 'Recebido'
}

function pickupLabel(order) {
  if (order.pickupCode) return <span className="customer-pickup-code">Código de retirada <strong>{order.pickupCode}</strong></span>
  if (order.status === 'aguardando_pagamento') return <small>Código disponível após a aprovação do pagamento.</small>
  return null
}

function orderLink(orderId) {
  return '#/acompanhar-pedido/' + orderId
}

function readRedemptionKeys() {
  try {
    return JSON.parse(sessionStorage.getItem(REDEMPTION_KEYS) || '{}') || {}
  } catch {
    return {}
  }
}

function CustomerLayout({ children }) {
  const { unitCount, openCart } = useCart()
  const [campus, setCampus] = useState({
    id: 1,
    nome: 'Campus Central',
    endereco: 'Rua das Palmeiras, 100',
  })

  return (
    <WireframeLayout
      query=""
      setQuery={() => {}}
      count={unitCount}
      openCart={openCart}
      campusSelecionado={campus}
      setCampusSelecionado={setCampus}
    >
      <div className="customer-page">{children}</div>
    </WireframeLayout>
  )
}

function PageHeading({ eyebrow = 'MINHA CONTA', title, description, action }) {
  return (
    <header className="customer-page__heading">
      <div>
        <span className="customer-page__eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  )
}

export function CustomerDashboard() {
  const { orders, total, completed, error, loading } = useOrders()
  const loyalty = usePolling(getLoyalty)
  const seals = loyalty.data?.stores.reduce((sum, store) => sum + store.balance, 0)
  const lastOrder = orders[0]

  return (
    <CustomerLayout>
      <PageHeading
        eyebrow="VISÃO GERAL"
        title="Meu painel"
        description="Acompanhe seus pedidos e aproveite melhor seu intervalo."
      />
      <section className="customer-stats">
        <article><span>Pedidos realizados</span><strong>{loading || (error && !orders.length) ? "—" : total}</strong><small>na sua conta</small></article>
        <article><span>Pedidos concluídos</span><strong>{loading || (error && !orders.length) ? "—" : completed}</strong><small>com retirada finalizada</small></article>
        <article><span>Selos disponíveis</span><strong>{seals ?? "—"}</strong><small>nas lojas participantes</small></article>
      </section>
      <section className="customer-panel">
        <div className="customer-panel__title">
          <div><span className="customer-page__eyebrow">ATIVIDADE RECENTE</span><h2>Seu último pedido</h2></div>
          <a href="#/pedidos">Ver todos <Icon name="arrow" size={16} /></a>
        </div>
        {(error || loyalty.error) && <p role="alert">{error || loyalty.error}</p>}
        {loading && <p role="status">Carregando pedidos…</p>}
        {lastOrder ? (
          <div className="customer-order-preview">
            <div><strong>Pedido #{lastOrder.orderId || '—'}</strong><small>{lastOrder.companyName || 'Estabelecimento'}</small>{pickupLabel(lastOrder)}</div>
            <span className="customer-status">{statusLabel(lastOrder)}</span>
            <a href={orderLink(lastOrder.orderId)}>Acompanhar pedido</a>
          </div>
        ) : !loading && !error && (
          <div className="customer-empty">
            <span className="customer-empty__icon"><Icon name="receipt" size={28} /></span>
            <h3>Você ainda não fez pedidos</h3>
            <p>Explore as empresas do campus e escolha algo para aproveitar seu intervalo.</p>
            <a className="customer-primary" href="#/">Explorar empresas</a>
          </div>
        )}
      </section>
      <section className="customer-shortcuts">
        <a href="#/pedidos"><Icon name="receipt" /><strong>Meus pedidos</strong><span>Consulte seu histórico</span></a>
        <a href="#/selos"><Icon name="seal" /><strong>Meus selos</strong><span>Acompanhe suas recompensas</span></a>
        <a href="#/perfil"><Icon name="user" /><strong>Meu perfil</strong><span>Atualize seus dados</span></a>
      </section>
    </CustomerLayout>
  )
}

export function CustomerOrders() {
  const [pages, setPages] = useState(1)
  const { orders, total, loading, error } = useOrders(pages)

  return (
    <CustomerLayout>
      <PageHeading
        eyebrow="HISTÓRICO"
        title="Meus pedidos"
        description="Consulte os pedidos da sua conta e acompanhe os que ainda estão em andamento."
      />
      <section className="customer-panel">
        {error && <p role="alert">{error}</p>}
        {loading && <p role="status">Carregando pedidos…</p>}
        {orders.length ? (
          <div className="customer-order-list">
            {orders.map(order => (
              <article className="customer-order-row" key={order.orderId}>
                <div className="customer-order-row__icon"><Icon name="receipt" size={21} /></div>
                <div className="customer-order-row__main">
                  <strong>Pedido #{order.orderId || '—'}</strong>
                  <span>{order.companyName || 'Estabelecimento'} · {order.createdAt ? new Date(order.createdAt).toLocaleDateString('pt-BR') : 'Data não informada'}</span>
                  {pickupLabel(order)}
                </div>
                <span className="customer-status">{statusLabel(order)}</span>
                <a className="customer-primary" href={orderLink(order.orderId)}>Acompanhar</a>
              </article>
            ))}
          </div>
        ) : (
          <div className="customer-empty">
            <span className="customer-empty__icon"><Icon name="receipt" size={28} /></span>
            <h3>Nenhum pedido por aqui ainda</h3>
            <p>Quando você finalizar um pedido, ele aparecerá nesta lista.</p>
            <a className="customer-primary" href="#/">Fazer meu primeiro pedido</a>
          </div>
        )}
        {pages * ORDER_PAGE_SIZE < total && (
          <button type="button" className="customer-secondary" onClick={() => setPages(page => page + 1)}>Carregar mais pedidos</button>
        )}
      </section>
    </CustomerLayout>
  )
}


export function CustomerRewards() {
  const [refreshVersion, refresh] = useState(0)
  const { data, loading, error } = usePolling(getLoyalty, refreshVersion)
  const [keys, setKeys] = useState(readRedemptionKeys)
  const [pending, setPending] = useState(null)
  const [actionError, setActionError] = useState('')
  const [redemption, setRedemption] = useState(null)
  const stores = (data?.stores ?? []).filter(store => store.enabled || store.balance > 0 || keys[store.companyId])
  const balance = stores.reduce((sum, store) => sum + store.balance, 0)

  function remember(companyId, key) {
    const next = { ...keys }
    if (key) next[companyId] = key
    else delete next[companyId]
    sessionStorage.setItem(REDEMPTION_KEYS, JSON.stringify(next))
    setKeys(next)
  }

  async function redeem(store) {
    if (pending !== null) return
    setPending(store.companyId)
    setActionError('')
    setRedemption(null)
    try {
      const key = keys[store.companyId] || crypto.randomUUID()
      remember(store.companyId, key)
      const result = await redeemLoyalty(store.companyId, key)
      remember(store.companyId, null)
      setRedemption(result)
    } catch (cause) {
      if ([400, 404, 409, 422].includes(cause.status)) remember(store.companyId, null)
      setActionError(cause.message)
    } finally {
      setPending(null)
      refresh(version => version + 1)
    }
  }

  return (
    <CustomerLayout>
      <PageHeading
        title="Meus selos"
        description="Ganhe um selo ao retirar um pedido pago em uma loja participante."
        action={data && <span className="customer-seal-count"><Icon name="seal" size={15} /> {balance} selos disponíveis</span>}
      />
      <section className="customer-panel">
        <div className="customer-panel__title"><h2>Troque seus selos</h2></div>
        {(error || actionError) && <p role="alert">{actionError || error}</p>}
        {loading && <p role="status">Carregando recompensas…</p>}
        {redemption && (
          <p className="customer-success" role="status">
            Resgate confirmado. {pickupLabel(redemption)} <a href={orderLink(redemption.orderId)}>Acompanhar retirada</a>
          </p>
        )}
        {data && !stores.length && <p>Nenhuma loja participante no momento.</p>}
        <div className="reward-grid">
          {stores.map(store => {
            const retry = Boolean(keys[store.companyId])
            const canRedeem = store.available && store.balance >= store.cost
            let buttonLabel = 'Resgatar recompensa'
            if (pending === store.companyId) buttonLabel = 'Resgatando…'
            else if (retry) buttonLabel = 'Verificar resgate'
            else if (!store.available) buttonLabel = 'Recompensa indisponível'
            else if (!canRedeem) buttonLabel = 'Selos insuficientes'
            return (
              <article className="reward-card" key={store.companyId}>
                <div className="reward-card__art">
                  <Icon name="seal" size={44} />
                  {store.cost && <b>{store.cost} selos</b>}
                </div>
                <div className="reward-card__body">
                  <small>{store.companyName}</small>
                  <h3>{store.productName || 'Recompensa indisponível'}</h3>
                  <p>Saldo nesta loja: {store.balance} selos.</p>
                  <button type="button" disabled={pending !== null || (!canRedeem && !retry)} onClick={() => redeem(store)}>
                    {buttonLabel}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </CustomerLayout>
  )
}

export function CustomerProfile() {
  const saved = (() => {
    try {
      const sessionClient = JSON.parse(sessionStorage.getItem('pedeCampusCliente') || '{}') || {}
      return sessionClient
    } catch { return {} }
  })()
  const [profile, setProfile] = useState({
    nome: saved.nome || '',
    email: saved.email || '',
    telefone: saved.telefone || '',
    matricula: saved.matricula || '',
    campus: saved.campus || String(saved.fk_campus_id_campus || '1'),
  })
  const [savedProfile, setSavedProfile] = useState(profile)
  const [editing, setEditing] = useState(!saved.nome)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getCustomerProfile(controller.signal).then(data => {
      const next = { nome: data.nome || '', email: data.email || '', telefone: data.telefone || '', matricula: data.matricula || '', campus: String(data.campusId || '1') }
      setProfile(next); setSavedProfile(next); setEditing(!next.nome)
    }).catch(() => {}).finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  function update(field, value) {
    setProfile((current) => ({ ...current, [field]: value }))
  }

  function save(event) {
    event.preventDefault()
    setSaving(true)
    updateCustomerProfile({ nome: profile.nome, email: profile.email, telefone: profile.telefone, matricula: profile.matricula, campusId: Number(profile.campus) }).then(data => {
      const next = { ...profile, campus: String(data.campusId || profile.campus) }
      setProfile(next); setSavedProfile(next); setEditing(false); setMessage('Dados salvos com sucesso.')
      try { const current = JSON.parse(sessionStorage.getItem('pedeCampusCliente') || '{}'); sessionStorage.setItem('pedeCampusCliente', JSON.stringify({ ...current, ...data, fk_campus_id_campus: data.campusId })) } catch {}
    }).catch(error => setMessage(error.message)).finally(() => setSaving(false))
  }

  const initials = profile.nome.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'PC'

  return (
    <CustomerLayout>
      <PageHeading title="Perfil e preferências" description="Mantenha seus dados atualizados e escolha seu campus principal." />
      <div className="profile-layout">
        <aside className="profile-card">
          <span className="profile-avatar">{initials}</span>
          <strong>{profile.nome || 'Seu nome'}</strong>
          <small>Estudante · PedeCampus</small>
          <span className="profile-verified">Perfil do estudante</span>
          <button type="button" className="customer-secondary" onClick={() => { sessionStorage.removeItem('pedeCampusToken'); sessionStorage.removeItem('pedeCampusTipo'); sessionStorage.removeItem('pedeCampusCliente'); sessionStorage.removeItem('pedeCampusEmpresa'); window.location.hash = '/login' }}>Sair da conta</button>
        </aside>
        <form className="customer-panel profile-form" onSubmit={save}>
          <div className="customer-panel__title">
            <div><span className="customer-page__eyebrow">DADOS PESSOAIS</span><h2>Suas informações</h2></div>
            {!editing && <button type="button" className="customer-secondary" onClick={() => setEditing(true)}>Editar dados</button>}
          </div>
          <div className="profile-fields">
            <label>Nome completo<input value={profile.nome} disabled={!editing} onChange={(e) => update('nome', e.target.value)} placeholder="Seu nome completo" required /></label>
            <label>E-mail<input type="email" value={profile.email} disabled={!editing} onChange={(e) => update('email', e.target.value)} placeholder="nome@faculdade.edu.br" required /></label>
            <label>Telefone<input value={profile.telefone} disabled={!editing} onChange={(e) => update('telefone', e.target.value)} placeholder="(00) 00000-0000" /></label>
            <label>Matrícula<input value={profile.matricula} disabled={!editing} onChange={(e) => update('matricula', e.target.value)} placeholder="Sua matrícula" /></label>
          </div>
          <div className="profile-campus">
            <span className="customer-page__eyebrow">CAMPUS PRINCIPAL</span>
            <div>
              <label className={profile.campus === '1' ? 'is-selected' : ''}><input type="radio" name="campus-profile" value="1" checked={profile.campus === '1'} disabled={!editing} onChange={(e) => update('campus', e.target.value)} /><span><strong>Campus Central</strong><small>Bloco A · Unidade principal</small></span></label>
              <label className={profile.campus === '2' ? 'is-selected' : ''}><input type="radio" name="campus-profile" value="2" checked={profile.campus === '2'} disabled={!editing} onChange={(e) => update('campus', e.target.value)} /><span><strong>Campus Norte</strong><small>Bloco C · Unidade norte</small></span></label>
            </div>
          </div>
          {message && <p className="customer-success" role="status">{message}</p>}
          {editing && <div className="profile-actions"><button type="button" className="customer-secondary" onClick={() => { setProfile(savedProfile); setEditing(false); setMessage('') }}>Cancelar</button><button className="customer-primary" type="submit" disabled={saving || loading}>{saving ? 'Salvando…' : 'Salvar alterações'}</button></div>}
        </form>
      </div>
    </CustomerLayout>
  )
}

export function CustomerNotifications() {
  return (
    <CustomerLayout>
      <PageHeading title="Notificações" description="Atualizações sobre seus pedidos e novidades das lojas do campus." />
      <section className="customer-panel customer-empty">
        <span className="customer-empty__icon"><Icon name="bell" size={28} /></span>
        <h3>Você está em dia!</h3>
        <p>Quando houver atualizações sobre seus pedidos, elas aparecerão aqui.</p>
        <a className="customer-primary" href="#/pedidos">Ver meus pedidos</a>
      </section>
    </CustomerLayout>
  )
}
