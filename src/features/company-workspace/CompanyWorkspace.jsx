import BrandLogo from '../../components/BrandLogo.jsx'

import { useEffect, useState } from 'react'
import { Icon } from '../establishments/Wireframe.jsx'
import CompanyOrderQueue from '../company-orders/CompanyOrderQueue.jsx'
import './company-workspace.css'

function getCompany() {
  try {
    return JSON.parse(sessionStorage.getItem('pedeCampusEmpresa') || '{}')
  } catch {
    return {}
  }
}


function CompanyLayout({ children, title }) {
  const company = getCompany()

  const links = [
    ['/empresa', 'Visão geral', 'panel'],
    ['/empresa/pedidos', 'Pedidos', 'receipt'],
    ['/empresa/produtos', 'Produtos', 'store'],
    ['/empresa/estoque', 'Estoque', 'cart'],
    ['/empresa/promocoes', 'Promoções', 'star'],
    ['/empresa/fidelidade', 'Fidelidade', 'star'],
    ['/empresa/perfil', 'Minha empresa', 'user'],
  ]

  const route = window.location.hash.slice(1) || '/empresa'

  function goToCustomerArea(event) {
    event.preventDefault()

    if (window.location.hash !== '#/') {
      window.location.hash = '/'
    } else {
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    }
  }

  return (
    <div className="company-workspace">
      <aside className="company-sidebar">
        <a
          href="#/"
          className="company-brand"
          aria-label="Pede Campus"
          onClick={goToCustomerArea}
        >
          <BrandLogo />
        </a>

        <small className="company-sidebar__label">GESTÃO</small>

        <nav>
          {links.map(([path, label, icon]) => (
            <a
              key={path}
              href={`#${path}`}
              className={route === path ? 'is-active' : ''}
            >
              <Icon name={icon} size={18} />
              {label}
            </a>
          ))}
        </nav>

        <div className="company-sidebar__bottom">
          <strong>Voltar para o cliente</strong>
          <p>Acesse o cardápio e faça pedidos.</p>

          <a href="#/" onClick={goToCustomerArea}>
            Área do cliente
          </a>

          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem('pedeCampusToken')
              sessionStorage.removeItem('pedeCampusTipo')
              sessionStorage.removeItem('pedeCampusEmpresa')
              sessionStorage.removeItem('pedeCampusCliente')
              window.location.hash = '/login'
            }}
          >
            Sair da conta
          </button>
        </div>
      </aside>

      <main className="company-workspace__main">
        <header className="company-workspace__topbar">
          <div>
            <small>ESTABELECIMENTO</small>
            <strong>{company.companyName || 'Minha empresa'}</strong>
          </div>

          <a
            href="#/empresa/perfil"
            onClick={(event) => {
              event.preventDefault()
              window.location.hash = '/empresa/perfil'
            }}
          >
            Minha empresa
          </a>

          <a href="#/" onClick={goToCustomerArea}>
            Área do cliente
          </a>
        </header>

        <div className="company-workspace__content">
          {title && (
            <p className="company-workspace__context">
              PAINEL DO ESTABELECIMENTO
            </p>
          )}

          {children}
        </div>
      </main>
    </div>
  )
}

function companyId() {
  const id = Number(getCompany().companyId)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

async function productRequest(path, options = {}) {
  const token = sessionStorage.getItem('pedeCampusToken')

  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  const body = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(
      body.error || 'Não foi possível concluir a operação.'
    )
  }

  return body
}

function useProducts() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const id = companyId()

  async function reload() {
    if (!id) {
      setError('Entre com uma conta de empresa para acessar o gerenciamento.')
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      const data = await productRequest(
        `/api/estabelecimentos/${id}/produtos/gerenciamento`
      )

      setProducts(Array.isArray(data) ? data : [])
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    reload()
  }, [id])

  return { products, setProducts, loading, error, reload, id }
}

function PageHeader({ title, description, action }) {
  return (
    <header className="company-page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </header>
  )
}


export function CompanyDashboard() {
  const { products, loading: loadingProducts } = useProducts()
  const [orders, setOrders] = useState([])
  const [ordersError, setOrdersError] = useState('')

  const [dashboardStats, setDashboardStats] = useState({
    totalOrders: 0,
    preparingOrders: 0,
    receivedTotal: 0,
  })

  useEffect(() => {
    let active = true
    const token = sessionStorage.getItem('pedeCampusToken')

    // Busca os pedidos recentes para exibir na tela
    fetch('/api/empresa/pedidos?limit=10&offset=0', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (r) => {
        const data = await r.json()

        if (!r.ok) {
          throw new Error(data.error || 'Erro ao consultar pedidos')
        }

        return data
      })
      .then((data) => {
        if (active) {
          setOrders(
            Array.isArray(data)
              ? data
              : data.orders || data.pedidos || []
          )
        }
      })
      .catch((err) => {
        if (active) setOrdersError(err.message)
      })

    // Busca os indicadores de TODOS os pedidos da empresa
    fetch('/api/empresa/dashboard', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (r) => {
        const data = await r.json()

        if (!r.ok) {
          throw new Error(
            data.error || 'Erro ao consultar indicadores'
          )
        }

        return data
      })
      .then((data) => {
        if (active) {
          setDashboardStats({
            totalOrders: Number(data.totalOrders || 0),
            preparingOrders: Number(data.preparingOrders || 0),
            receivedTotal: Number(data.receivedTotal || 0),
          })
        }
      })
      .catch((err) => {
        if (active) setOrdersError(err.message)
      })

    return () => {
      active = false
    }
  }, [])

  const company = getCompany()

  return (
    <CompanyLayout title="Visão geral">
      <PageHeader
        title={`Olá, ${company.companyName || 'estabelecimento'}`}
        description="Acompanhe o movimento do seu estabelecimento hoje."
        action={
          <a className="company-primary" href="#/empresa/produtos">
            + Novo produto
          </a>
        }
      />

      <div className="company-metrics">
        <article>
          <small>Total de pedidos</small>
          <strong>{dashboardStats.totalOrders}</strong>
          <span>Pedidos registrados</span>
        </article>

        <article>
          <small>Em preparo</small>
          <strong>
            {String(dashboardStats.preparingOrders).padStart(2, '0')}
          </strong>
          <span>Pedidos pagos na fila de produção</span>
        </article>

        <article>
          <small>Produtos cadastrados</small>
          <strong>{loadingProducts ? '—' : products.length}</strong>
          <span>Ativos e inativos</span>
        </article>

        <article>
          <small>Total recebido</small>
          <strong>
            {dashboardStats.receivedTotal.toLocaleString('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            })}
          </strong>
          <span>Pagamentos aprovados, sem estorno</span>
        </article>
      </div>

      <div className="company-dashboard-grid">
        <section className="company-card">
          <div className="company-card__heading">
            <div>
              <small>TEMPO REAL</small>
              <h2>Pedidos recentes</h2>
            </div>
            <a href="#/empresa/pedidos">Ver todos ›</a>
          </div>

          {ordersError && (
            <p className="company-error">{ordersError}</p>
          )}

          {!orders.length && !ordersError && (
            <p className="company-muted">
              Nenhum pedido disponível no momento.
            </p>
          )}

          {orders.slice(0, 5).map((order, index) => (
            <div
              className="company-recent-order"
              key={order.orderId || order.id || index}
            >
              <strong>#{order.orderId || order.id}</strong>
              <span>
                {order.customerName || order.nome_cliente || 'Cliente'}
              </span>
              <small>
                {order.preparationStatus ||
                  order.status ||
                  'Recebido'}
              </small>
            </div>
          ))}
        </section>

        <section className="company-card company-quick-links">
          <small>ACESSO RÁPIDO</small>
          <h2>Gerencie sua loja</h2>

          <a href="#/empresa/produtos">
            Cadastrar e editar produtos <Icon name="arrow" size={16} />
          </a>

          <a href="#/empresa/estoque">
            Consultar estoque <Icon name="arrow" size={16} />
          </a>

          <a href="#/empresa/promocoes">
            Ver promoções <Icon name="arrow" size={16} />
          </a>

          <a href="#/empresa/fidelidade">
            Gerenciar fidelidade <Icon name="arrow" size={16} />
          </a>
        </section>
      </div>
    </CompanyLayout>
  )
}

export function CompanyProducts() {
  const { products, setProducts, loading, error, reload, id } = useProducts()

  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'Lanches',
    price: '',
    stock: '0',
  })

  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null)

  async function save(event) {
    event.preventDefault()
    if (!id) return

    setSaving(true)
    setMessage('')

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      unitPriceCents: Math.round(
        Number(form.price.replace(',', '.')) * 100
      ),
      stockQuantity: Number(form.stock),
    }

    try {
      if (editing) {
        await productRequest(
          `/api/estabelecimentos/${id}/produtos/${editing.productId}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        )

        await productRequest(
          `/api/estabelecimentos/${id}/produtos/${editing.productId}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({ active: editing.active !== false }),
          }
        )

        setMessage('Produto atualizado.')
      } else {
        await productRequest(
          `/api/estabelecimentos/${id}/produtos`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        )

        setMessage('Produto cadastrado com sucesso.')
      }

      setForm({
        name: '',
        description: '',
        category: 'Lanches',
        price: '',
        stock: '0',
      })

      setEditing(null)
      await reload()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setSaving(false)
    }
  }

  function startEdit(product) {
    setEditing(product)

    setForm({
      name: product.name,
      description: product.description || '',
      category: product.category || 'Outros',
      price: (product.unitPriceCents / 100)
        .toFixed(2)
        .replace('.', ','),
      stock: String(product.stockQuantity || 0),
    })
  }

  async function toggle(product) {
    try {
      await productRequest(
        `/api/estabelecimentos/${id}/produtos/${product.productId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !product.active }),
        }
      )

      setProducts((current) =>
        current.map((item) =>
          item.productId === product.productId
            ? { ...item, active: !item.active }
            : item
        )
      )
    } catch (err) {
      setMessage(err.message)
    }
  }

  return (
    <CompanyLayout title="Produtos">
      <PageHeader
        title="Produtos"
        description="Cadastre e mantenha atualizado o cardápio do seu estabelecimento."
      />

      <div className="company-products-layout">
        <form
          className="company-card company-product-form"
          onSubmit={save}
        >
          <h2>{editing ? 'Editar produto' : 'Novo produto'}</h2>

          <label>
            Nome do produto
            <input
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
              required
              maxLength={100}
            />
          </label>

          <label>
            Descrição
            <textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              maxLength={255}
            />
          </label>

          <label>
            Categoria
            <select
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value })
              }
            >
              <option>Lanches</option>
              <option>Bebidas</option>
              <option>Refeições</option>
              <option>Sobremesas</option>
              <option>Outros</option>
            </select>
          </label>

          <div className="company-form-row">
            <label>
              Preço (R$)
              <input
                value={form.price}
                onChange={(e) =>
                  setForm({ ...form, price: e.target.value })
                }
                inputMode="decimal"
                required
              />
            </label>

            <label>
              Estoque inicial
              <input
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(e) =>
                  setForm({ ...form, stock: e.target.value })
                }
                required
                disabled={Boolean(editing)}
              />
            </label>
          </div>

          <button className="company-primary" disabled={saving}>
            {saving
              ? 'Salvando…'
              : editing
                ? 'Salvar alterações'
                : 'Cadastrar produto'}
          </button>

          {editing && (
            <p className="company-muted">
              O estoque não é alterado pela edição do produto nesta versão.
            </p>
          )}

          {editing && (
            <button
              type="button"
              className="company-cancel"
              onClick={() => {
                setEditing(null)
                setForm({
                  name: '',
                  description: '',
                  category: 'Lanches',
                  price: '',
                  stock: '0',
                })
              }}
            >
              Cancelar edição
            </button>
          )}

          {message && (
            <p className="company-muted" role="status">
              {message}
            </p>
          )}
        </form>

        <section className="company-card">
          <div className="company-card__heading">
            <div>
              <small>CATÁLOGO</small>
              <h2>Seus produtos</h2>
            </div>
            <button
              type="button"
              className="company-cancel"
              onClick={reload}
            >
              Atualizar
            </button>
          </div>

          {loading && (
            <p className="company-muted">Carregando produtos…</p>
          )}

          {error && <p className="company-error">{error}</p>}

          {!loading && !products.length && (
            <p className="company-muted">
              Nenhum produto cadastrado.
            </p>
          )}

          <div className="company-product-list">
            {products.map((product) => (
              <article key={product.productId}>
                <div>
                  <strong>{product.name}</strong>
                  <small>
                    {product.category} ·{' '}
                    {(product.unitPriceCents / 100).toLocaleString(
                      'pt-BR',
                      { style: 'currency', currency: 'BRL' }
                    )}{' '}
                    · Estoque: {product.stockQuantity}
                  </small>
                </div>

                <span
                  className={
                    product.active
                      ? 'company-active'
                      : 'company-inactive'
                  }
                >
                  {product.active ? 'Ativo' : 'Inativo'}
                </span>

                <button
                  type="button"
                  onClick={() => startEdit(product)}
                >
                  Editar
                </button>

                <button
                  type="button"
                  onClick={() => toggle(product)}
                >
                  {product.active ? 'Desativar' : 'Ativar'}
                </button>
              </article>
            ))}
          </div>
        </section>
      </div>
    </CompanyLayout>
  )
}

export function CompanyInventory() {
  const { products, loading, error, reload, id } = useProducts()
  const [savingId, setSavingId] = useState(null)
  const [feedback, setFeedback] = useState({
    type: '',
    message: '',
  })

  async function saveStock(event, product) {
    event.preventDefault()

    const form = event.currentTarget
    const quantity = Number(form.quantity.value)
    const expiryDate = form.expiryDate.value || null

    if (!Number.isInteger(quantity) || quantity < 0) {
      setFeedback({
        type: 'error',
        message: 'Informe uma quantidade inteira igual ou maior que zero.',
      })
      return
    }

    setSavingId(product.productId)
    setFeedback({ type: '', message: '' })

    try {
      await productRequest(
        `/api/estabelecimentos/${id}/produtos/${product.productId}/estoque`,
        {
          method: 'PATCH',
          body: JSON.stringify({ quantity, expiryDate }),
        }
      )

      await reload()

      setFeedback({
        type: 'success',
        message: `Estoque de ${product.name} atualizado com sucesso!`,
      })
    } catch (err) {
      setFeedback({ type: 'error', message: err.message })
    } finally {
      setSavingId(null)
    }
  }

  return (
    <CompanyLayout title="Estoque">
      <PageHeader
        title="Estoque"
        description="Consulte e atualize as quantidades e datas de validade dos produtos."
        action={
          <button
            className="company-cancel"
            onClick={reload}
          >
            Atualizar
          </button>
        }
      />

      <section className="company-card">
        <div className="company-card__heading">
          <div>
            <small>CONTROLE DE ESTOQUE</small>
            <h2>Produtos e quantidades</h2>
          </div>
        </div>

        {loading && (
          <p className="company-muted">Carregando estoque…</p>
        )}

        {error && <p className="company-error">{error}</p>}

        {feedback.message && (
          <p
            className={
              feedback.type === 'success'
                ? 'company-muted'
                : 'company-error'
            }
          >
            {feedback.message}
          </p>
        )}

        <div className="company-inventory-list">
          {products.map((product) => (
            <article key={product.productId}>
              <div>
                <strong>{product.name}</strong>
                <small>
                  {product.stockQuantity <= 5
                    ? 'Estoque baixo'
                    : 'Disponível'}
                </small>
              </div>

              <form onSubmit={(event) => saveStock(event, product)}>
                <label>
                  Quantidade disponível
                  <input
                    name="quantity"
                    type="number"
                    min="0"
                    step="1"
                    defaultValue={product.stockQuantity}
                    required
                  />
                </label>

                <label>
                  Data de validade
                  <input
                    name="expiryDate"
                    type="date"
                    defaultValue={
                      product.expiryDate
                        ? String(product.expiryDate).slice(0, 10)
                        : ''
                    }
                  />
                </label>

                <button
                  type="submit"
                  className="company-primary"
                  disabled={savingId === product.productId}
                >
                  {savingId === product.productId
                    ? 'Salvando…'
                    : 'Salvar alterações'}
                </button>
              </form>
            </article>
          ))}

          {!loading && !error && products.length === 0 && (
            <p className="company-muted">
              Nenhum produto cadastrado.
            </p>
          )}
        </div>
      </section>
    </CompanyLayout>
  )
}

export function CompanyPromotions() {
  const id = companyId()
  const [promos, setPromos] = useState([])
  const [title, setTitle] = useState('')
  const [discount, setDiscount] = useState('10')

  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  )

  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 7 * 86400000)
      .toISOString()
      .slice(0, 10)
  )

  const [message, setMessage] = useState('')

  async function reload() {
    try {
      const data = await productRequest(
        `/api/estabelecimentos/${id}/promocoes/gerenciamento`
      )
      setPromos(Array.isArray(data) ? data : [])
    } catch (err) {
      setMessage(err.message)
    }
  }

  useEffect(() => {
    if (id) reload()
  }, [id])

  async function add(event) {
    event.preventDefault()
    setMessage('')

    try {
      await productRequest(
        `/api/estabelecimentos/${id}/promocoes`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            discount: Number(discount),
            startDate,
            endDate,
          }),
        }
      )

      setTitle('')
      setMessage('Promoção cadastrada com sucesso.')
      await reload()
    } catch (err) {
      setMessage(err.message)
    }
  }

  async function remove(promotionId) {
    try {
      await productRequest(
        `/api/estabelecimentos/${id}/promocoes/${promotionId}`,
        { method: 'DELETE' }
      )
      await reload()
    } catch (err) {
      setMessage(err.message)
    }
  }

  return (
    <CompanyLayout title="Promoções">
      <PageHeader
        title="Promoções"
        description="Cadastre ofertas válidas para os clientes aplicarem aos pedidos."
      />

      <div className="company-products-layout">
        <form
          className="company-card company-product-form"
          onSubmit={add}
        >
          <h2>Nova promoção</h2>

          <label>
            Nome da oferta
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Combo do intervalo"
              required
              maxLength={100}
            />
          </label>

          <label>
            Desconto (%)
            <input
              type="number"
              min="1"
              max="90"
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              required
            />
          </label>

          <label>
            Início da promoção
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </label>

          <label>
            Fim da promoção
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </label>

          <button className="company-primary">
            Criar promoção
          </button>

          {message && (
            <p className="company-muted" role="status">
              {message}
            </p>
          )}
        </form>

        <section className="company-card">
          <h2>Ofertas cadastradas</h2>

          {!promos.length && (
            <p className="company-muted">
              Nenhuma promoção criada.
            </p>
          )}

          {promos.map((promo) => (
            <article
              className="company-promo-row"
              key={promo.promotionId}
            >
              <div>
                <small>
                  {promo.discount}% OFF ·{' '}
                  {promo.active ? 'Ativa' : 'Inativa'}
                </small>
                <strong>{promo.title}</strong>
                <small>
                  De {String(promo.startDate).slice(0, 10)} até{' '}
                  {String(promo.endDate).slice(0, 10)}
                </small>
              </div>

              {promo.active && (
                <button
                  type="button"
                  onClick={() => remove(promo.promotionId)}
                >
                  Desativar
                </button>
              )}
            </article>
          ))}
        </section>
      </div>
    </CompanyLayout>
  )
}

export function CompanyLoyalty() {
  const [active, setActive] = useState(false)
  const [rewards, setRewards] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)

  const emptyForm = {
    name: '',
    description: '',
    sealCost: '5',
    availableQuantity: '',
  }

  const [form, setForm] = useState(emptyForm)

  async function reload() {
    setLoading(true)
    setError('')

    try {
      const data = await productRequest('/api/fidelidade/empresa')

      setActive(Boolean(data.active))
      setRewards(Array.isArray(data.rewards) ? data.rewards : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    reload()
  }, [])

  async function toggleProgram() {
    setSaving(true)
    setMessage('')
    setError('')

    try {
      const data = await productRequest('/api/fidelidade/empresa', {
        method: 'PUT',
        body: JSON.stringify({ active: !active }),
      })

      setActive(Boolean(data.active))

      setMessage(
        data.active
          ? 'Programa de fidelidade ativado!'
          : 'Programa de fidelidade desativado.'
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  function startEdit(reward) {
    setEditingId(reward.id)

    setForm({
      name: reward.name || '',
      description: reward.description || '',
      sealCost: String(reward.sealCost),
      availableQuantity:
        reward.availableQuantity === null
          ? ''
          : String(reward.availableQuantity),
    })

    setMessage('')
    setError('')
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function saveReward(event) {
    event.preventDefault()

    setSaving(true)
    setMessage('')
    setError('')

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      sealCost: Number(form.sealCost),
      availableQuantity:
        form.availableQuantity.trim() === ''
          ? null
          : Number(form.availableQuantity),
    }

    try {
      if (editingId) {
        await productRequest(
          `/api/fidelidade/empresa/recompensas/${editingId}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          }
        )

        setMessage('Recompensa atualizada com sucesso.')
      } else {
        await productRequest(
          '/api/fidelidade/empresa/recompensas',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        )

        setMessage('Recompensa cadastrada com sucesso.')
      }

      cancelEdit()
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleReward(reward) {
    setError('')
    setMessage('')

    try {
      await productRequest(
        `/api/fidelidade/empresa/recompensas/${reward.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !reward.active }),
        }
      )

      setMessage(
        reward.active
          ? 'Recompensa desativada.'
          : 'Recompensa ativada.'
      )

      await reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <CompanyLayout title="Fidelidade">
      <PageHeader
        title="Programa de fidelidade"
        description="Ofereça recompensas e incentive os clientes a voltarem à sua loja."
      />

      <section className="company-card">
        <div className="company-card__heading">
          <div>
            <small>CONFIGURAÇÃO</small>
            <h2>Programa de selos</h2>
          </div>

          <span
            className={
              active ? 'company-active' : 'company-inactive'
            }
          >
            {active ? 'Ativo' : 'Inativo'}
          </span>
        </div>

        <p className="company-muted">
          Cada pedido retirado gera um selo para o cliente quando o
          programa está ativo.
        </p>

        <button
          type="button"
          className="company-primary"
          onClick={toggleProgram}
          disabled={saving || loading}
        >
          {saving
            ? 'Salvando...'
            : active
              ? 'Desativar programa'
              : 'Ativar programa'}
        </button>
      </section>

      <div className="company-products-layout">
        <form
          className="company-card company-product-form"
          onSubmit={saveReward}
        >
          <h2>
            {editingId ? 'Editar recompensa' : 'Nova recompensa'}
          </h2>

          <label>
            Nome da recompensa
            <input
              value={form.name}
              onChange={(event) =>
                updateForm('name', event.target.value)
              }
              placeholder="Ex.: Café gratuito"
              maxLength={100}
              required
            />
          </label>

          <label>
            Descrição
            <textarea
              value={form.description}
              onChange={(event) =>
                updateForm('description', event.target.value)
              }
              placeholder="Descreva a recompensa"
              maxLength={255}
            />
          </label>

          <label>
            Custo em selos
            <input
              type="number"
              min="1"
              step="1"
              value={form.sealCost}
              onChange={(event) =>
                updateForm('sealCost', event.target.value)
              }
              required
            />
          </label>

          <label>
            Quantidade disponível
            <input
              type="number"
              min="0"
              step="1"
              value={form.availableQuantity}
              onChange={(event) =>
                updateForm('availableQuantity', event.target.value)
              }
              placeholder="Deixe vazio para ilimitada"
            />
          </label>

          <button className="company-primary" disabled={saving}>
            {saving
              ? 'Salvando...'
              : editingId
                ? 'Salvar alterações'
                : 'Cadastrar recompensa'}
          </button>

          {editingId && (
            <button
              type="button"
              className="company-cancel"
              onClick={cancelEdit}
            >
              Cancelar edição
            </button>
          )}
        </form>

        <section className="company-card">
          <div className="company-card__heading">
            <div>
              <small>RECOMPENSAS</small>
              <h2>Produtos para resgate</h2>
            </div>

            <button
              type="button"
              className="company-cancel"
              onClick={reload}
            >
              Atualizar
            </button>
          </div>

          {loading && (
            <p className="company-muted">
              Carregando recompensas...
            </p>
          )}

          {!loading && rewards.length === 0 && (
            <p className="company-muted">
              Nenhuma recompensa cadastrada ainda.
            </p>
          )}

          <div className="company-product-list">
            {rewards.map((reward) => (
              <article key={reward.id}>
                <div>
                  <strong>{reward.name}</strong>
                  <small>
                    {reward.sealCost} selos ·{' '}
                    {reward.availableQuantity === null
                      ? 'Quantidade ilimitada'
                      : `${reward.availableQuantity} disponíveis`}
                  </small>

                  {reward.description && (
                    <small>{reward.description}</small>
                  )}
                </div>

                <span
                  className={
                    reward.active
                      ? 'company-active'
                      : 'company-inactive'
                  }
                >
                  {reward.active ? 'Ativa' : 'Inativa'}
                </span>

                <button
                  type="button"
                  onClick={() => startEdit(reward)}
                >
                  Editar
                </button>

                <button
                  type="button"
                  onClick={() => toggleReward(reward)}
                >
                  {reward.active ? 'Desativar' : 'Ativar'}
                </button>
              </article>
            ))}
          </div>
        </section>
      </div>

      {message && (
        <p className="company-success" role="status">
          {message}
        </p>
      )}

      {error && (
        <p className="company-error" role="alert">
          {error}
        </p>
      )}
    </CompanyLayout>
  )
}

export function CompanyProfile() {
  const [form, setForm] = useState({
    companyName: '',
    cnpj: '',
    email: '',
    phone: '',
    responsibleName: '',
    responsibleCpf: '',
    location: '',
    openingHours: '',
  })

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    productRequest('/api/empresa/perfil')
      .then((data) => {
        if (active) {
          setForm({
            companyName: data.companyName || '',
            cnpj: data.cnpj || '',
            email: data.email || '',
            phone: data.phone || '',
            responsibleName: data.responsibleName || '',
            responsibleCpf: data.responsibleCpf || '',
            location: data.location || '',
            openingHours: data.openingHours || '',
          })
        }
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  function update(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')

    try {
      const data = await productRequest(
        '/api/empresa/perfil',
        {
          method: 'PATCH',
          body: JSON.stringify(form),
        }
      )

      const updated = data.empresa

      setForm({
        companyName: updated.companyName || '',
        cnpj: updated.cnpj || '',
        email: updated.email || '',
        phone: updated.phone || '',
        responsibleName: updated.responsibleName || '',
        responsibleCpf: updated.responsibleCpf || '',
        location: updated.location || '',
        openingHours: updated.openingHours || '',
      })

      const sessionCompany = getCompany()

      sessionStorage.setItem(
        'pedeCampusEmpresa',
        JSON.stringify({
          ...sessionCompany,
          companyName: updated.companyName,
          email: updated.email,
        })
      )

      setMessage('Dados da empresa atualizados com sucesso.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const fields = [
    ['companyName', 'Nome do estabelecimento', 'text', 100],
    ['cnpj', 'CNPJ', 'text', 20],
    ['email', 'E-mail comercial', 'email', 150],
    ['phone', 'Telefone', 'tel', 20],
    ['responsibleName', 'Nome do responsável', 'text', 100],
    ['responsibleCpf', 'CPF do responsável', 'text', 20],
    ['location', 'Localização no campus / bloco', 'text', 255],
    ['openingHours', 'Horário de funcionamento', 'text', 100],
  ]

  return (
    <CompanyLayout title="Minha empresa">
      <PageHeader
        title="Perfil da empresa"
        description="Atualize os dados e as informações de contato do seu estabelecimento."
      />

      <form
        className="company-card company-profile-form"
        onSubmit={save}
      >
        <div className="company-profile-form__intro">
          <span className="company-profile-avatar">
            {(form.companyName || 'P').slice(0, 1).toUpperCase()}
          </span>

          <div>
            <h2>{form.companyName || 'Minha empresa'}</h2>
            <p>
              Essas informações identificam sua loja para os clientes.
            </p>
          </div>
        </div>

        {loading && (
          <p className="company-muted">
            Carregando dados da empresa…
          </p>
        )}

        {error && (
          <p className="company-error" role="alert">
            {error}
          </p>
        )}

        <div className="company-profile-fields">
          {fields.map(([key, label, type, maxLength]) => (
            <label key={key}>
              {label}
              <input
                type={type}
                value={form[key]}
                maxLength={maxLength}
                onChange={(event) =>
                  update(key, event.target.value)
                }
                required={['companyName', 'email'].includes(key)}
              />
            </label>
          ))}
        </div>

        {message && (
          <p className="company-success" role="status">
            {message}
          </p>
        )}

        <div className="company-profile-actions">
          <button
            className="company-primary"
            disabled={loading || saving}
          >
            {saving ? 'Salvando…' : 'Salvar alterações'}
          </button>

          <button
            type="button"
            className="company-cancel"
            onClick={() => {
              window.location.hash = '/empresa'
            }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </CompanyLayout>
  )
}

export function CompanyOrdersPage() {
  return (
    <CompanyLayout title="Pedidos">
      <CompanyOrderQueue />
    </CompanyLayout>
  )
}
