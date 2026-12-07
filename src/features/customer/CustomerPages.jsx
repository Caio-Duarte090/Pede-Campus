
import { useEffect, useState } from 'react'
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

function isRetiredOrder(order) {
  const status = String(
    order.preparationStatus ||
    order.status_preparo ||
    order.status ||
    ''
  ).toLowerCase().trim()

  return ['retirado', 'retirada'].includes(status)
}

function readActiveOrders() {
  return readOrders().filter((order) => !isRetiredOrder(order))
}

function getCustomerToken() {
  return sessionStorage.getItem('pedeCampusToken')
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
  const orders = readActiveOrders()
  const lastOrder = orders[0]

  const [summary, setSummary] = useState({
    inProgress: 0,
    retired: 0,
  })

  const [summaryLoading, setSummaryLoading] = useState(true)
  const [summaryError, setSummaryError] = useState('')

  const [totalSeals, setTotalSeals] = useState(0)
  const [sealsLoading, setSealsLoading] = useState(true)
  const [sealsError, setSealsError] = useState('')

  // Carrega o resumo dos pedidos do cliente
  useEffect(() => {
    let active = true

    async function loadSummary() {
      try {
        const token = getCustomerToken()

        if (!token) {
          throw new Error('Faça login novamente para consultar seus pedidos.')
        }

        const response = await fetch('/api/pedidos/resumo', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            data.error || 'Não foi possível carregar o resumo dos pedidos.'
          )
        }

        if (active) {
          setSummary({
            inProgress: Number(data.inProgress || 0),
            retired: Number(data.retired || 0),
          })
        }
      } catch (error) {
        if (active) {
          setSummaryError(
            error.message || 'Erro ao consultar os pedidos.'
          )
        }
      } finally {
        if (active) {
          setSummaryLoading(false)
        }
      }
    }

    loadSummary()

    return () => {
      active = false
    }
  }, [])

  // Carrega os selos de fidelidade do cliente
  useEffect(() => {
    let active = true

    async function loadSeals() {
      try {
        const token = getCustomerToken()

        if (!token) {
          throw new Error('Faça login novamente para consultar seus selos.')
        }

        const response = await fetch('/api/fidelidade/cliente', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            data.error || 'Não foi possível carregar seus selos.'
          )
        }

        if (!Array.isArray(data)) {
          throw new Error('A resposta dos selos está em formato inválido.')
        }

        const total = data.reduce((sum, store) => {
          return sum + Math.max(0, Number(store.balance) || 0)
        }, 0)

        if (active) {
          setTotalSeals(total)
        }
      } catch (error) {
        if (active) {
          setSealsError(error.message || 'Erro ao consultar os selos.')
          console.error('Erro ao carregar selos:', error)
        }
      } finally {
        if (active) {
          setSealsLoading(false)
        }
      }
    }

    loadSeals()

    return () => {
      active = false
    }
  }, [])

  return (
    <CustomerLayout>
      <PageHeading
        eyebrow="VISÃO GERAL"
        title="Meu painel"
        description="Acompanhe seus pedidos e aproveite melhor seu intervalo."
      />

      <section className="customer-stats">
        <article>
          <span>Pedidos em andamento</span>
          <strong>
            {summaryLoading ? '—' : summary.inProgress}
          </strong>
          <small>Pedidos registrados na sua conta</small>
        </article>

        <article>
          <span>Pedidos retirados</span>
          <strong>
            {summaryLoading ? '—' : summary.retired}
          </strong>
          <small>Total de pedidos já retirados</small>
        </article>

        <article>
          <span>Selos acumulados</span>
          <strong>
            {sealsLoading ? '—' : totalSeals}
          </strong>
          <small>
            {totalSeals === 1 ? 'Selo disponível' : 'Selos disponíveis'}
          </small>
        </article>
      </section>

      {summaryError && (
        <p className="customer-error" role="alert">
          {summaryError}
        </p>
      )}

      {sealsError && (
        <p className="customer-error" role="alert">
          {sealsError}
        </p>
      )}

      <section className="customer-panel">
        <div className="customer-panel__title">
          <div>
            <span className="customer-page__eyebrow">ATIVIDADE RECENTE</span>
            <h2>Seu último pedido em andamento</h2>
          </div>

          <a href="#/pedidos">
            Ver todos <Icon name="arrow" size={16} />
          </a>
        </div>

        {lastOrder ? (
          <div className="customer-order-preview">
            <div>
              <strong>Pedido #{lastOrder.orderId || '—'}</strong>
              <small>
                {lastOrder.companyName || 'Estabelecimento'}
              </small>
            </div>

            <span className="customer-status">
              {lastOrder.preparationStatus ||
                lastOrder.status_preparo ||
                lastOrder.status ||
                'Recebido'}
            </span>

            <a
              href="#/acompanhar-pedido"
              onClick={() =>
                sessionStorage.setItem(
                  'ultimoPedidoId',
                  String(lastOrder.orderId || '')
                )
              }
            >
              Acompanhar pedido
            </a>
          </div>
        ) : (
          <div className="customer-empty">
            <span className="customer-empty__icon">
              <Icon name="receipt" size={28} />
            </span>

            <h3>Você não tem pedidos em andamento</h3>
            <p>
              Explore as empresas do campus e escolha algo para aproveitar
              seu intervalo.
            </p>

            <a className="customer-primary" href="#/">
              Explorar empresas
            </a>
          </div>
        )}
      </section>

      <section className="customer-shortcuts">
        <a href="#/pedidos">
          <Icon name="receipt" />
          <strong>Meus pedidos</strong>
          <span>Consulte seus pedidos em andamento</span>
        </a>

        <a href="#/selos">
          <Icon name="seal" />
          <strong>Meus selos</strong>
          <span>Acompanhe suas recompensas</span>
        </a>

        <a href="#/perfil">
          <Icon name="user" />
          <strong>Meu perfil</strong>
          <span>Atualize seus dados</span>
        </a>
      </section>
    </CustomerLayout>
  )
}

export function CustomerOrders() {
  const orders = readActiveOrders()

  return (
    <CustomerLayout>
      <PageHeading
        eyebrow="PEDIDOS ATIVOS"
        title="Meus pedidos"
        description="Acompanhe os pedidos que ainda estão em andamento. Pedidos retirados deixam esta lista."
      />

      <section className="customer-panel">
        {orders.length ? (
          <div className="customer-order-list">
            {orders.map((order, index) => (
              <article
                className="customer-order-row"
                key={order.orderId || index}
              >
                <div className="customer-order-row__icon">
                  <Icon name="receipt" size={21} />
                </div>

                <div className="customer-order-row__main">
                  <strong>Pedido #{order.orderId || '—'}</strong>

                  <span>
                    {order.companyName || 'Estabelecimento'} ·{' '}
                    {order.createdAt
                      ? new Date(order.createdAt).toLocaleDateString('pt-BR')
                      : 'Data não informada'}
                  </span>
                </div>

                <span className="customer-status">
                  {order.preparationStatus ||
                    order.status_preparo ||
                    order.status ||
                    'Recebido'}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.setItem(
                      'ultimoPedidoId',
                      String(order.orderId || '')
                    )
                    window.location.hash = '/acompanhar-pedido'
                  }}
                >
                  Acompanhar
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="customer-empty">
            <span className="customer-empty__icon">
              <Icon name="receipt" size={28} />
            </span>

            <h3>Nenhum pedido em andamento</h3>
            <p>
              Seus novos pedidos aparecerão aqui até serem retirados.
            </p>

            <a className="customer-primary" href="#/">
              Fazer meu pedido
            </a>
          </div>
        )}
      </section>
    </CustomerLayout>
  )
}

export function CustomerRewards() {
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [redeeming, setRedeeming] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadRewards() {
      setLoading(true)
      setError('')

      try {
        const token = getCustomerToken()

        if (!token) {
          throw new Error('Faça login novamente para consultar seus selos.')
        }

        const response = await fetch('/api/fidelidade/cliente', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            data.error || 'Não foi possível carregar seus selos.'
          )
        }

        if (active) {
          setStores(Array.isArray(data) ? data : [])
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Erro ao consultar os selos.')
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadRewards()

    return () => {
      active = false
    }
  }, [refreshKey])

  async function redeemReward(rewardId) {
    setRedeeming(rewardId)
    setMessage('')
    setError('')

    try {
      const token = getCustomerToken()

      if (!token) {
        throw new Error('Faça login novamente para resgatar recompensas.')
      }

      const response = await fetch('/api/fidelidade/resgates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rewardId }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.error || 'Não foi possível resgatar a recompensa.'
        )
      }

      setMessage(data.message || 'Recompensa resgatada com sucesso!')
      setRefreshKey((current) => current + 1)
    } catch (err) {
      setError(err.message || 'Erro ao realizar o resgate.')
    } finally {
      setRedeeming(null)
    }
  }

  const totalSeals = stores.reduce(
    (total, store) => total + Number(store.balance || 0),
    0
  )

  return (
    <CustomerLayout>
      <PageHeading
        title="Meus selos"
        description="Acumule selos nos estabelecimentos participantes e troque por recompensas."
        action={
          <span className="customer-seal-count">
            <Icon name="seal" size={15} />
            {totalSeals} selos disponíveis
          </span>
        }
      />

      {message && (
        <p className="customer-success" role="status">
          {message}
        </p>
      )}

      {error && (
        <p className="customer-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <section className="customer-panel">
          <p>Carregando seus selos e recompensas...</p>
        </section>
      ) : stores.length === 0 ? (
        <section className="customer-panel customer-empty">
          <span className="customer-empty__icon">
            <Icon name="seal" size={28} />
          </span>

          <h3>Nenhum programa de fidelidade disponível</h3>
          <p>
            Quando uma loja ativar seu programa de fidelidade, ele aparecerá
            aqui.
          </p>
        </section>
      ) : (
        stores.map((store) => {
          const balance = Math.max(0, Number(store.balance || 0))

          const firstRewardCost = store.rewards?.length
            ? Math.max(
                1,
                Math.min(
                  ...store.rewards.map((reward) =>
                    Math.max(1, Number(reward.sealCost || 1))
                  )
                )
              )
            : 5

          const progress = Math.min(balance, firstRewardCost)
          const remaining = Math.max(0, firstRewardCost - balance)

          return (
            <section className="customer-panel" key={store.companyId}>
              <div className="customer-panel__title">
                <div>
                  <span className="customer-page__eyebrow">
                    PROGRAMA DE FIDELIDADE
                  </span>
                  <h2>{store.companyName}</h2>
                </div>

                <span className="customer-seal-count">
                  <Icon name="seal" size={15} />
                  {balance} {balance === 1 ? 'selo' : 'selos'}
                </span>
              </div>

              <div
                style={{
                  background: '#f8f7ff',
                  border: '1px solid #e9e2f5',
                  borderRadius: '14px',
                  padding: '22px',
                  marginBottom: '24px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                    marginBottom: '18px',
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '18px',
                        color: '#30234a',
                      }}
                    >
                      Seus selos adquiridos
                    </h3>

                    <p
                      style={{
                        margin: '5px 0 0',
                        color: '#746b80',
                        fontSize: '14px',
                      }}
                    >
                      Cada pedido retirado pode render um selo.
                    </p>
                  </div>

                  <strong
                    style={{
                      color: '#7045c5',
                      fontSize: '16px',
                    }}
                  >
                    {balance} de {firstRewardCost} selos
                  </strong>
                </div>

                <div
                  aria-label={`${balance} selos adquiridos`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  {Array.from(
                    { length: firstRewardCost },
                    (_, index) => {
                      const acquired = index < progress

                      return (
                        <div
                          key={index}
                          title={
                            acquired ? 'Selo adquirido' : 'Selo pendente'
                          }
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: acquired ? '#7045c5' : '#ebe6f2',
                            color: acquired ? '#ffffff' : '#aaa0b9',
                            border: acquired
                              ? '2px solid #7045c5'
                              : '2px dashed #b9aecb',
                            boxSizing: 'border-box',
                            fontSize: '21px',
                            fontWeight: 'bold',
                            flexShrink: 0,
                          }}
                        >
                          {acquired ? '✓' : '○'}
                        </div>
                      )
                    }
                  )}
                </div>

                <p
                  style={{
                    margin: '16px 0 0',
                    color: '#625970',
                    fontSize: '14px',
                  }}
                >
                  {remaining === 0
                    ? 'Você já possui selos suficientes para resgatar a recompensa mais acessível!'
                    : `Faltam ${remaining} ${
                        remaining === 1 ? 'selo' : 'selos'
                      } para alcançar a recompensa mais acessível.`}
                </p>

                {balance > firstRewardCost && (
                  <p
                    style={{
                      margin: '8px 0 0',
                      color: '#7045c5',
                      fontWeight: '600',
                      fontSize: '13px',
                    }}
                  >
                    Você também possui {balance - firstRewardCost}{' '}
                    {balance - firstRewardCost === 1
                      ? 'selo adicional.'
                      : 'selos adicionais.'}
                  </p>
                )}
              </div>

              {store.rewards?.length ? (
                <div className="reward-grid">
                  {store.rewards.map((reward) => {
                    const enoughSeals =
                      balance >= Number(reward.sealCost)

                    const soldOut =
                      reward.availableQuantity !== null &&
                      Number(reward.availableQuantity) <= 0

                    return (
                      <article className="reward-card" key={reward.id}>
                        <div className="reward-card__art">
                          <span>🎁</span>
                          <b>{reward.sealCost} selos</b>
                        </div>

                        <div className="reward-card__body">
                          <small>{store.companyName}</small>
                          <h3>{reward.name}</h3>

                          <p>
                            {reward.description ||
                              'Recompensa disponível nesta loja.'}
                          </p>

                          {reward.availableQuantity !== null && (
                            <small>
                              Quantidade disponível: {reward.availableQuantity}
                            </small>
                          )}

                          <button
                            type="button"
                            disabled={
                              !enoughSeals ||
                              soldOut ||
                              redeeming === reward.id
                            }
                            onClick={() => redeemReward(reward.id)}
                          >
                            {redeeming === reward.id
                              ? 'Resgatando...'
                              : soldOut
                                ? 'Esgotado'
                                : enoughSeals
                                  ? 'Resgatar recompensa'
                                  : `Faltam ${
                                      Number(reward.sealCost) - balance
                                    } selos`}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="customer-empty">
                  <p>Esta loja ainda não cadastrou recompensas.</p>
                </div>
              )}
            </section>
          )
        })
      )}
    </CustomerLayout>
  )
}

export function CustomerProfile() {
  const saved = (() => {
    try {
      const localProfile =
        JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {}

      const sessionClient =
        JSON.parse(sessionStorage.getItem('pedeCampusCliente') || '{}') || {}

      return { ...sessionClient, ...localProfile }
    } catch {
      return {}
    }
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

  const initials =
    profile.nome
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'PC'

  return (
    <CustomerLayout>
      <PageHeading
        title="Perfil e preferências"
        description="Mantenha seus dados atualizados e escolha seu campus principal."
      />

      <div className="profile-layout">
        <aside className="profile-card">
          <span className="profile-avatar">{initials}</span>
          <strong>{profile.nome || 'Seu nome'}</strong>
          <small>Estudante · PedeCampus</small>
          <span className="profile-verified">Perfil do estudante</span>

          <button
            type="button"
            className="customer-secondary"
            onClick={() => {
              sessionStorage.removeItem('pedeCampusToken')
              sessionStorage.removeItem('pedeCampusTipo')
              sessionStorage.removeItem('pedeCampusCliente')
              sessionStorage.removeItem('pedeCampusEmpresa')
              window.location.hash = '/login'
            }}
          >
            Sair da conta
          </button>
        </aside>

        <form className="customer-panel profile-form" onSubmit={save}>
          <div className="customer-panel__title">
            <div>
              <span className="customer-page__eyebrow">DADOS PESSOAIS</span>
              <h2>Suas informações</h2>
            </div>

            {!editing && (
              <button
                type="button"
                className="customer-secondary"
                onClick={() => setEditing(true)}
              >
                Editar dados
              </button>
            )}
          </div>

          <div className="profile-fields">
            <label>
              Nome completo
              <input
                value={profile.nome}
                disabled={!editing}
                onChange={(e) => update('nome', e.target.value)}
                placeholder="Seu nome completo"
                required
              />
            </label>

            <label>
              E-mail
              <input
                type="email"
                value={profile.email}
                disabled={!editing}
                onChange={(e) => update('email', e.target.value)}
                placeholder="nome@faculdade.edu.br"
                required
              />
            </label>

            <label>
              Telefone
              <input
                value={profile.telefone}
                disabled={!editing}
                onChange={(e) => update('telefone', e.target.value)}
                placeholder="(00) 00000-0000"
              />
            </label>

            <label>
              Matrícula
              <input
                value={profile.matricula}
                disabled={!editing}
                onChange={(e) => update('matricula', e.target.value)}
                placeholder="Sua matrícula"
              />
            </label>
          </div>

          <div className="profile-campus">
            <span className="customer-page__eyebrow">CAMPUS PRINCIPAL</span>

            <div>
              <label className={profile.campus === '1' ? 'is-selected' : ''}>
                <input
                  type="radio"
                  name="campus-profile"
                  value="1"
                  checked={profile.campus === '1'}
                  disabled={!editing}
                  onChange={(e) => update('campus', e.target.value)}
                />
                <span>
                  <strong>Campus Central</strong>
                  <small>Bloco A · Unidade principal</small>
                </span>
              </label>

              <label className={profile.campus === '2' ? 'is-selected' : ''}>
                <input
                  type="radio"
                  name="campus-profile"
                  value="2"
                  checked={profile.campus === '2'}
                  disabled={!editing}
                  onChange={(e) => update('campus', e.target.value)}
                />
                <span>
                  <strong>Campus Norte</strong>
                  <small>Bloco C · Unidade norte</small>
                </span>
              </label>
            </div>
          </div>

          {message && (
            <p className="customer-success" role="status">
              {message}
            </p>
          )}

          {editing && (
            <div className="profile-actions">
              <button
                type="button"
                className="customer-secondary"
                onClick={() => setEditing(false)}
              >
                Cancelar
              </button>

              <button className="customer-primary" type="submit">
                Salvar alterações
              </button>
            </div>
          )}
        </form>
      </div>
    </CustomerLayout>
  )
}

export function CustomerNotifications() {
  return (
    <CustomerLayout>
      <PageHeading
        title="Notificações"
        description="Atualizações sobre seus pedidos e novidades das lojas do campus."
      />

      <section className="customer-panel customer-empty">
        <span className="customer-empty__icon">
          <Icon name="bell" size={28} />
        </span>

        <h3>Você está em dia!</h3>
        <p>
          Quando houver atualizações sobre seus pedidos, elas aparecerão aqui.
        </p>

        <a className="customer-primary" href="#/pedidos">
          Ver meus pedidos
        </a>
      </section>
    </CustomerLayout>
  )
}
