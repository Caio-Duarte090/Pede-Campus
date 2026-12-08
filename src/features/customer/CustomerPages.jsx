import { useState } from 'react'
import { WireframeLayout, Icon } from '../establishments/Wireframe.jsx'
import { useCart } from '../cart/useCart.js'
import './customer-pages.css'

const PROFILE_KEY = 'pedeCampusPerfil'
const ORDERS_KEY = 'pedeCampusPedidos'

function readOrders() {
  try {
    const value = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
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
  const orders = readOrders()
  const lastOrder = orders[0]
  const completed = orders.filter((order) =>
    ['completed', 'finalizado', 'concluido', 'concluído'].includes(
      String(order.status || '').toLowerCase()
    )
  ).length

  return (
    <CustomerLayout>
      <PageHeading
        eyebrow="VISÃO GERAL"
        title="Meu painel"
        description="Acompanhe seus pedidos e aproveite melhor seu intervalo."
      />
      <section className="customer-stats">
        <article><span>Pedidos realizados</span><strong>{orders.length}</strong><small>neste dispositivo</small></article>
        <article><span>Pedidos concluídos</span><strong>{completed}</strong><small>com retirada finalizada</small></article>
        <article><span>Selos acumulados</span><strong>{completed}</strong><small>1 selo por pedido concluído</small></article>
      </section>
      <section className="customer-panel">
        <div className="customer-panel__title">
          <div><span className="customer-page__eyebrow">ATIVIDADE RECENTE</span><h2>Seu último pedido</h2></div>
          <a href="#/pedidos">Ver todos <Icon name="arrow" size={16} /></a>
        </div>
        {lastOrder ? (
          <div className="customer-order-preview">
            <div><strong>Pedido #{lastOrder.orderId || '—'}</strong><small>{lastOrder.companyName || 'Estabelecimento'}</small></div>
            <span className="customer-status">{lastOrder.status || 'Recebido'}</span>
            <a href="#/acompanhar-pedido" onClick={() => sessionStorage.setItem('ultimoPedidoId', String(lastOrder.orderId || ''))}>Acompanhar pedido</a>
          </div>
        ) : (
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
  const orders = readOrders()

  return (
    <CustomerLayout>
      <PageHeading
        eyebrow="HISTÓRICO"
        title="Meus pedidos"
        description="Consulte os pedidos feitos neste dispositivo e acompanhe os que ainda estão em andamento."
      />
      <section className="customer-panel">
        {orders.length ? (
          <div className="customer-order-list">
            {orders.map((order, index) => (
              <article className="customer-order-row" key={order.orderId || index}>
                <div className="customer-order-row__icon"><Icon name="receipt" size={21} /></div>
                <div className="customer-order-row__main">
                  <strong>Pedido #{order.orderId || '—'}</strong>
                  <span>{order.companyName || 'Estabelecimento'} · {order.createdAt ? new Date(order.createdAt).toLocaleDateString('pt-BR') : 'Data não informada'}</span>
                </div>
                <span className="customer-status">{order.status || 'Recebido'}</span>
                <button type="button" onClick={() => {
                  sessionStorage.setItem('ultimoPedidoId', String(order.orderId || ''))
                  window.location.hash = '/acompanhar-pedido'
                }}>Acompanhar</button>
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
      </section>
    </CustomerLayout>
  )
}

export function CustomerRewards() {
  const orders = readOrders()
  const seals = orders.filter((order) =>
    ['completed', 'finalizado', 'concluido', 'concluído'].includes(
      String(order.status || '').toLowerCase()
    )
  ).length
  const progress = seals % 10

  const rewards = [
    { name: 'Café gelado', store: 'Café Central', cost: 4, kind: 'drink' },
    { name: 'Salgado do dia', store: 'Sabor do Campus', cost: 6, kind: 'snack' },
    { name: 'Bowl da casa', store: 'Sabor do Campus', cost: 10, kind: 'bowl' },
  ]

  return (
    <CustomerLayout>
      <PageHeading title="Meus selos" description="Faça pedidos, acumule selos e troque por produtos nas lojas participantes." action={<span className="customer-seal-count"><Icon name="seal" size={15} /> {seals} selos disponíveis</span>} />
      <section className="rewards-progress">
        <div className="rewards-progress__copy">
          <span>SEU PROGRESSO</span>
          <h2>Cada pedido concluído deixa sua próxima recompensa mais perto.</h2>
          <p>Você recebe 1 selo a cada pedido concluído em uma loja participante.</p>
          <div className="rewards-dots" aria-label={`${progress} de 10 selos`}>
            {Array.from({ length: 10 }, (_, i) => <span key={i} className={i < progress ? 'is-filled' : ''}>{i < progress ? '★' : ''}</span>)}
          </div>
          <strong>{progress}/10 selos</strong>
        </div>
        <div className="rewards-progress__gift"><span>🎁</span><strong>Próxima recompensa</strong><small>{10 - progress} selos para completar</small></div>
      </section>
      <section className="customer-panel">
        <div className="customer-panel__title"><div><span className="customer-page__eyebrow">LOJA DE RECOMPENSAS</span><h2>Troque seus selos</h2></div><small>As recompensas dependem da disponibilidade das lojas.</small></div>
        <div className="reward-grid">
          {rewards.map((reward) => (
            <article className="reward-card" key={reward.name}>
              <div className={`reward-card__art reward-card__art--${reward.kind}`}><span>{reward.kind === 'drink' ? '🥤' : reward.kind === 'snack' ? '🥪' : '🥣'}</span><b>{reward.cost} selos</b></div>
              <div className="reward-card__body"><small>{reward.store}</small><h3>{reward.name}</h3><p>Recompensa para aproveitar no campus.</p><button type="button" disabled={seals < reward.cost} title={seals < reward.cost ? `Você precisa de ${reward.cost - seals} selo(s) a mais` : 'Consulte a disponibilidade na loja'}>{seals >= reward.cost ? 'Consultar disponibilidade' : 'Ainda não disponível'}</button></div>
            </article>
          ))}
        </div>
      </section>
    </CustomerLayout>
  )
}

export function CustomerProfile() {
  const saved = (() => {
    try {
      const localProfile = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {}
      const sessionClient = JSON.parse(sessionStorage.getItem('pedeCampusCliente') || '{}') || {}
      return { ...sessionClient, ...localProfile }
    } catch { return {} }
  })()
  const [profile, setProfile] = useState({
    nome: saved.nome || '',
    email: saved.email || '',
    telefone: saved.telefone || '',
    matricula: saved.matricula || '',
    campus: saved.campus || String(saved.fk_campus_id_campus || '1'),
  })
  const [editing, setEditing] = useState(!saved.nome)
  const [message, setMessage] = useState('')

  function update(field, value) {
    setProfile((current) => ({ ...current, [field]: value }))
  }

  function save(event) {
    event.preventDefault()
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
    setEditing(false)
    setMessage('Dados salvos neste dispositivo.')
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
          {editing && <div className="profile-actions"><button type="button" className="customer-secondary" onClick={() => setEditing(false)}>Cancelar</button><button className="customer-primary" type="submit">Salvar alterações</button></div>}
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
