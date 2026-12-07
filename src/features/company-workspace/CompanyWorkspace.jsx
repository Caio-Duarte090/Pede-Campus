import { useEffect, useState } from 'react'
import { Icon } from '../establishments/Wireframe.jsx'
import CompanyOrderQueue from '../company-orders/CompanyOrderQueue.jsx'
import './company-workspace.css'

function getCompany() {
  try { return JSON.parse(sessionStorage.getItem('pedeCampusEmpresa') || '{}') } catch { return {} }
}

function CompanyLayout({ children, title }) {
  const company = getCompany()
  const links = [
    ['/empresa', 'Visão geral', 'panel'],
    ['/empresa/pedidos', 'Pedidos', 'receipt'],
    ['/empresa/produtos', 'Produtos', 'store'],
    ['/empresa/estoque', 'Estoque', 'cart'],
    ['/empresa/promocoes', 'Promoções', 'star'],
    ['/empresa/perfil', 'Minha empresa', 'user'],
  ]
  const route = window.location.hash.slice(1) || '/empresa'

  return (
    <div className="company-workspace">
      <aside className="company-sidebar">
        <a href="#/" className="company-brand"><span>P</span>PedeCampus</a>
        <small className="company-sidebar__label">GESTÃO</small>
        <nav>
          {links.map(([path, label, icon]) => (
            <a key={path} href={`#${path}`} className={route === path ? 'is-active' : ''}>
              <Icon name={icon} size={18} />{label}
            </a>
          ))}
        </nav>
        <div className="company-sidebar__bottom">
          <strong>Voltar para o cliente</strong>
          <p>Acesse o cardápio e faça pedidos.</p>
          <a href="#/">Área do cliente</a>
          <button type="button" onClick={() => { sessionStorage.removeItem('pedeCampusToken'); sessionStorage.removeItem('pedeCampusTipo'); sessionStorage.removeItem('pedeCampusEmpresa'); sessionStorage.removeItem('pedeCampusCliente'); window.location.hash = '/login' }}>Sair da conta</button>
        </div>
      </aside>
      <main className="company-workspace__main">
        <header className="company-workspace__topbar">
          <div><small>ESTABELECIMENTO</small><strong>{company.companyName || 'Minha empresa'}</strong></div>
          <a href="#/perfil" onClick={(e) => { e.preventDefault(); window.location.hash = '/empresa/perfil' }}>Minha empresa</a>
          <a href="#/">Área do cliente</a>
        </header>
        <div className="company-workspace__content">
          {title && <p className="company-workspace__context">PAINEL DO ESTABELECIMENTO</p>}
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
  if (!response.ok) throw new Error(body.error || 'Não foi possível concluir a operação.')
  return body
}

function useProducts() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const id = companyId()

  async function reload() {
    if (!id) { setError('Entre com uma conta de empresa para acessar o gerenciamento.'); setLoading(false); return }
    setLoading(true)
    try {
      const data = await productRequest(`/api/estabelecimentos/${id}/produtos/gerenciamento`)
      setProducts(Array.isArray(data) ? data : [])
      setError('')
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  useEffect(() => { reload() }, [id])
  return { products, setProducts, loading, error, reload, id }
}

function PageHeader({ title, description, action }) {
  return <header className="company-page-heading"><div><h1>{title}</h1><p>{description}</p></div>{action}</header>
}

export function CompanyDashboard() {
  const { products, loading: loadingProducts } = useProducts()
  const [orders, setOrders] = useState([])
  const [ordersError, setOrdersError] = useState('')
  useEffect(() => {
    let active = true
    const token = sessionStorage.getItem('pedeCampusToken')
    fetch('/api/empresa/pedidos?limit=10&offset=0', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (r) => { const data = await r.json(); if (!r.ok) throw new Error(data.error || 'Erro ao consultar pedidos'); return data })
      .then((data) => { if (active) setOrders(Array.isArray(data) ? data : data.orders || data.pedidos || []) })
      .catch((err) => { if (active) setOrdersError(err.message) })
    return () => { active = false }
  }, [])
  const company = getCompany()
  const preparing = orders.filter((order) => ['em_preparo', 'preparing'].includes(String(order.status || order.preparationStatus).toLowerCase())).length
  const total = orders.reduce((sum, order) => sum + Number(order.totalCents || 0), 0)
  return (
    <CompanyLayout title="Visão geral">
      <PageHeader title={`Olá, ${company.companyName || 'estabelecimento'}`} description="Acompanhe o movimento do seu estabelecimento hoje." action={<a className="company-primary" href="#/empresa/produtos">+ Novo produto</a>} />
      <div className="company-metrics">
        <article><small>Pedidos recentes</small><strong>{orders.length}</strong><span>Pedidos carregados</span></article>
        <article><small>Em preparo</small><strong>{String(preparing).padStart(2, '0')}</strong><span>Na fila de produção</span></article>
        <article><small>Produtos cadastrados</small><strong>{loadingProducts ? '—' : products.length}</strong><span>Ativos e inativos</span></article>
        <article><small>Total dos pedidos listados</small><strong>{(total / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong><span>Valor dos pedidos carregados</span></article>
      </div>
      <div className="company-dashboard-grid">
        <section className="company-card">
          <div className="company-card__heading"><div><small>TEMPO REAL</small><h2>Pedidos recentes</h2></div><a href="#/empresa/pedidos">Ver todos ›</a></div>
          {ordersError && <p className="company-error">{ordersError}</p>}
          {!orders.length && !ordersError && <p className="company-muted">Nenhum pedido disponível no momento.</p>}
          {orders.slice(0, 5).map((order, index) => <div className="company-recent-order" key={order.orderId || order.id || index}><strong>#{order.orderId || order.id}</strong><span>{order.customerName || order.nome_cliente || 'Cliente'}</span><small>{order.status || order.preparationStatus || 'Recebido'}</small></div>)}
        </section>
        <section className="company-card company-quick-links">
          <small>ACESSO RÁPIDO</small><h2>Gerencie sua loja</h2>
          <a href="#/empresa/produtos">Cadastrar e editar produtos <Icon name="arrow" size={16} /></a>
          <a href="#/empresa/estoque">Consultar estoque <Icon name="arrow" size={16} /></a>
          <a href="#/empresa/promocoes">Ver promoções <Icon name="arrow" size={16} /></a>
        </section>
      </div>
    </CompanyLayout>
  )
}

export function CompanyProducts() {
  const { products, setProducts, loading, error, reload, id } = useProducts()
  const [form, setForm] = useState({ name: '', description: '', category: 'Lanches', price: '', stock: '0' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null)

  async function save(event) {
    event.preventDefault()
    if (!id) return
    setSaving(true); setMessage('')
    const payload = { name: form.name.trim(), description: form.description.trim(), category: form.category, unitPriceCents: Math.round(Number(form.price.replace(',', '.')) * 100), stockQuantity: Number(form.stock) }
    try {
      if (editing) {
        await productRequest(`/api/estabelecimentos/${id}/produtos/${editing.productId}`, { method: 'PUT', body: JSON.stringify(payload) })
        await productRequest(`/api/estabelecimentos/${id}/produtos/${editing.productId}/status`, { method: 'PATCH', body: JSON.stringify({ active: editing.active !== false }) })
        setMessage('Produto atualizado.')
      } else {
        await productRequest(`/api/estabelecimentos/${id}/produtos`, { method: 'POST', body: JSON.stringify(payload) })
        setMessage('Produto cadastrado com sucesso.')
      }
      setForm({ name: '', description: '', category: 'Lanches', price: '', stock: '0' }); setEditing(null); await reload()
    } catch (err) { setMessage(err.message) } finally { setSaving(false) }
  }

  function startEdit(product) {
    setEditing(product)
    setForm({ name: product.name, description: product.description || '', category: product.category || 'Outros', price: (product.unitPriceCents / 100).toFixed(2).replace('.', ','), stock: String(product.stockQuantity || 0) })
  }

  async function toggle(product) {
    try {
      await productRequest(`/api/estabelecimentos/${id}/produtos/${product.productId}/status`, { method: 'PATCH', body: JSON.stringify({ active: !product.active }) })
      setProducts((current) => current.map((item) => item.productId === product.productId ? { ...item, active: !item.active } : item))
    } catch (err) { setMessage(err.message) }
  }

  return (
    <CompanyLayout title="Produtos">
      <PageHeader title="Produtos" description="Cadastre e mantenha atualizado o cardápio do seu estabelecimento." />
      <div className="company-products-layout">
        <form className="company-card company-product-form" onSubmit={save}>
          <h2>{editing ? 'Editar produto' : 'Novo produto'}</h2>
          <label>Nome do produto<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={100} /></label>
          <label>Descrição<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={255} /></label>
          <label>Categoria<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option>Lanches</option><option>Bebidas</option><option>Refeições</option><option>Sobremesas</option><option>Outros</option></select></label>
          <div className="company-form-row"><label>Preço (R$)<input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="decimal" required /></label><label>Estoque inicial<input type="number" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} required disabled={Boolean(editing)} /></label></div>
          <button className="company-primary" disabled={saving}>{saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Cadastrar produto'}</button>
          {editing && <p className="company-muted">O estoque não é alterado pela edição do produto nesta versão.</p>}
          {editing && <button type="button" className="company-cancel" onClick={() => { setEditing(null); setForm({ name: '', description: '', category: 'Lanches', price: '', stock: '0' }) }}>Cancelar edição</button>}
          {message && <p className="company-muted" role="status">{message}</p>}
        </form>
        <section className="company-card">
          <div className="company-card__heading"><div><small>CATÁLOGO</small><h2>Seus produtos</h2></div><button type="button" className="company-cancel" onClick={reload}>Atualizar</button></div>
          {loading && <p className="company-muted">Carregando produtos…</p>}
          {error && <p className="company-error">{error}</p>}
          {!loading && !products.length && <p className="company-muted">Nenhum produto cadastrado.</p>}
          <div className="company-product-list">{products.map((product) => <article key={product.productId}><div><strong>{product.name}</strong><small>{product.category} · {(product.unitPriceCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} · Estoque: {product.stockQuantity}</small></div><span className={product.active ? 'company-active' : 'company-inactive'}>{product.active ? 'Ativo' : 'Inativo'}</span><button type="button" onClick={() => startEdit(product)}>Editar</button><button type="button" onClick={() => toggle(product)}>{product.active ? 'Desativar' : 'Ativar'}</button></article>)}</div>
        </section>
      </div>
    </CompanyLayout>
  )
}

export function CompanyInventory() {
  const { products, loading, error, reload, id } = useProducts()
  const [drafts, setDrafts] = useState({})
  const [message, setMessage] = useState('')
  function value(product, field) { return drafts[product.productId]?.[field] ?? (field === 'quantity' ? String(product.stockQuantity) : (product.expiryDate ? String(product.expiryDate).slice(0, 10) : '')) }
  function change(product, field, next) { setDrafts(current => ({ ...current, [product.productId]: { ...(current[product.productId] || {}), [field]: next } })) }
  async function save(product) {
    setMessage('')
    try {
      await productRequest(`/api/estabelecimentos/${id}/produtos/${product.productId}/estoque`, { method: 'PATCH', body: JSON.stringify({ quantity: Number(value(product, 'quantity')), expiryDate: value(product, 'expiryDate') || null }) })
      setMessage(`Estoque de ${product.name} atualizado.`); setDrafts(current => { const next = {...current}; delete next[product.productId]; return next }); await reload()
    } catch (err) { setMessage(err.message) }
  }
  return <CompanyLayout title="Estoque"><PageHeader title="Estoque" description="Atualize as quantidades e acompanhe a validade dos produtos da sua loja." action={<button className="company-cancel" onClick={reload}>Atualizar</button>} /><section className="company-card"><div className="company-card__heading"><div><small>CONTROLE DE ESTOQUE</small><h2>Produtos, quantidades e validade</h2></div></div>{loading && <p className="company-muted">Carregando estoque…</p>}{error && <p className="company-error">{error}</p>}{message && <p className="company-muted" role="status">{message}</p>}<div className="company-inventory-list">{products.map(product => <article key={product.productId} className="company-inventory-row"><div className="company-inventory-name"><strong>{product.name}</strong><small>{product.category}</small></div><label>Quantidade<input type="number" min="0" step="1" value={value(product, 'quantity')} onChange={e => change(product, 'quantity', e.target.value)} /></label><label>Data de validade<input type="date" value={value(product, 'expiryDate')} onChange={e => change(product, 'expiryDate', e.target.value)} /></label><button type="button" className="company-primary" onClick={() => save(product)}>Salvar</button></article>)}</div>{!loading && !products.length && <p className="company-muted">Nenhum produto cadastrado.</p>}</section></CompanyLayout>
}

export function CompanyPromotions() {
  const id = companyId()
  const [promos, setPromos] = useState([])
  const [title, setTitle] = useState('')
  const [discount, setDiscount] = useState('10')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))
  const [message, setMessage] = useState('')
  async function reload() { try { const data = await productRequest(`/api/estabelecimentos/${id}/promocoes/gerenciamento`); setPromos(Array.isArray(data) ? data : []) } catch (err) { setMessage(err.message) } }
  useEffect(() => { if (id) reload() }, [id])
  async function add(event) { event.preventDefault(); setMessage(''); try { await productRequest(`/api/estabelecimentos/${id}/promocoes`, { method: 'POST', body: JSON.stringify({ title: title.trim(), discount: Number(discount), startDate, endDate }) }); setTitle(''); setMessage('Promoção cadastrada com sucesso.'); await reload() } catch (err) { setMessage(err.message) } }
  async function remove(promotionId) { try { await productRequest(`/api/estabelecimentos/${id}/promocoes/${promotionId}`, { method: 'DELETE' }); await reload() } catch (err) { setMessage(err.message) } }
  return <CompanyLayout title="Promoções"><PageHeader title="Promoções" description="Cadastre ofertas válidas para os clientes aplicarem aos pedidos." /><div className="company-products-layout"><form className="company-card company-product-form" onSubmit={add}><h2>Nova promoção</h2><label>Nome da oferta<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Combo do intervalo" required maxLength={100} /></label><label>Desconto (%)<input type="number" min="1" max="90" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} required /></label><label>Início da promoção<input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} required /></label><label>Fim da promoção<input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} required /></label><button className="company-primary">Criar promoção</button>{message && <p className="company-muted" role="status">{message}</p>}</form><section className="company-card"><h2>Ofertas cadastradas</h2>{!promos.length && <p className="company-muted">Nenhuma promoção criada.</p>}{promos.map(promo => <article className="company-promo-row" key={promo.promotionId}><div><small>{promo.discount}% OFF · {promo.active ? 'Ativa' : 'Inativa'}</small><strong>{promo.title}</strong><small>De {String(promo.startDate).slice(0,10)} até {String(promo.endDate).slice(0,10)}</small></div>{promo.active && <button type="button" onClick={() => remove(promo.promotionId)}>Desativar</button>}</article>)}</section></div></CompanyLayout>
}

export function CompanyProfile() {
  const [form, setForm] = useState({ companyName: '', cnpj: '', email: '', phone: '', responsibleName: '', responsibleCpf: '', location: '', openingHours: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    productRequest('/api/empresa/perfil')
      .then((data) => { if (active) setForm({ companyName: data.companyName || '', cnpj: data.cnpj || '', email: data.email || '', phone: data.phone || '', responsibleName: data.responsibleName || '', responsibleCpf: data.responsibleCpf || '', location: data.location || '', openingHours: data.openingHours || '' }) })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function update(field, value) { setForm(current => ({ ...current, [field]: value })) }

  async function save(event) {
    event.preventDefault(); setSaving(true); setMessage(''); setError('')
    try {
      const data = await productRequest('/api/empresa/perfil', { method: 'PATCH', body: JSON.stringify(form) })
      const updated = data.empresa
      setForm({ companyName: updated.companyName || '', cnpj: updated.cnpj || '', email: updated.email || '', phone: updated.phone || '', responsibleName: updated.responsibleName || '', responsibleCpf: updated.responsibleCpf || '', location: updated.location || '', openingHours: updated.openingHours || '' })
      const sessionCompany = getCompany()
      sessionStorage.setItem('pedeCampusEmpresa', JSON.stringify({ ...sessionCompany, companyName: updated.companyName, email: updated.email }))
      setMessage('Dados da empresa atualizados com sucesso.')
    } catch (err) { setError(err.message) } finally { setSaving(false) }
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
      <PageHeader title="Perfil da empresa" description="Atualize os dados e as informações de contato do seu estabelecimento." />
      <form className="company-card company-profile-form" onSubmit={save}>
        <div className="company-profile-form__intro"><span className="company-profile-avatar">{(form.companyName || 'P').slice(0, 1).toUpperCase()}</span><div><h2>{form.companyName || 'Minha empresa'}</h2><p>Essas informações identificam sua loja para os clientes.</p></div></div>
        {loading && <p className="company-muted">Carregando dados da empresa…</p>}
        {error && <p className="company-error" role="alert">{error}</p>}
        <div className="company-profile-fields">
          {fields.map(([key, label, type, maxLength]) => <label key={key}>{label}<input type={type} value={form[key]} maxLength={maxLength} onChange={event => update(key, event.target.value)} required={['companyName', 'email'].includes(key)} /></label>)}
        </div>
        {message && <p className="company-success" role="status">{message}</p>}
        <div className="company-profile-actions"><button className="company-primary" disabled={loading || saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button><button type="button" className="company-cancel" onClick={() => window.location.hash = '/empresa'}>Cancelar</button></div>
      </form>
    </CompanyLayout>
  )
}

export function CompanyOrdersPage() {
  return <CompanyLayout title="Pedidos"><CompanyOrderQueue /></CompanyLayout>
}
