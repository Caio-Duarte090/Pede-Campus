import { useEffect, useRef, useState } from 'react'
import BrandLogo from '../../components/BrandLogo.jsx'
import { Icon } from '../establishments/Wireframe.jsx'
import { companyStatusLabel, getOrderStatus } from '../company-orders/companyOrdersModel.js'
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
    ['/empresa/fidelidade', 'Fidelidade', 'seal'],
    ['/empresa/perfil', 'Minha empresa', 'user'],
  ]
  const route = window.location.hash.slice(1) || '/empresa'

  return (
    <div className="company-workspace">
      <aside className="company-sidebar">
        <a href="#/" className="company-brand" aria-label="PedeCampus"><BrandLogo /></a>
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
  if (!response.ok) {
    const error = new Error(body.error || 'Não foi possível concluir a operação.')
    error.status = response.status
    throw error
  }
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
    const controller = new AbortController()
    let timer
    async function refresh() {
      try {
        const next = await productRequest('/api/empresa/pedidos?limit=10&offset=0', { signal: controller.signal })
        if (!controller.signal.aborted) {
          setOrders(next)
          setOrdersError('')
        }
      } catch (cause) {
        if (!controller.signal.aborted) setOrdersError(cause.message)
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 10000)
      }
    }
    refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])
  const company = getCompany()
  const preparing = orders.filter((order) => getOrderStatus(order) === 'em_preparo').length
  const total = orders.reduce((sum, order) => sum + Number(order.totalCents ?? Number(order.total || 0) * 100), 0)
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
          {orders.slice(0, 5).map((order, index) => <div className="company-recent-order" key={order.orderId || order.id || index}><strong>#{order.orderId || order.id}</strong><span>{order.customerName || order.nome_cliente || 'Cliente'}</span><small>{companyStatusLabel(getOrderStatus(order))}</small></div>)}
        </section>
        <section className="company-card company-quick-links">
          <small>ACESSO RÁPIDO</small><h2>Gerencie sua loja</h2>
          <a href="#/empresa/produtos">Cadastrar e editar produtos <Icon name="arrow" size={16} /></a>
          <a href="#/empresa/estoque">Ajustar estoque <Icon name="arrow" size={16} /></a>
          <a href="#/empresa/promocoes">Ver promoções <Icon name="arrow" size={16} /></a>
        </section>
      </div>
    </CompanyLayout>
  )
}

const PRODUCT_IMAGE_PRESETS = [['/fotos-cardapio/coxinha.jpg', 'Coxinha'], ['/fotos-cardapio/pao-de-queijo.jpg', 'Pão de queijo'], ['/fotos-cardapio/suco-de-laranja.jpg', 'Suco de laranja'], ['/fotos-cardapio/x-burguer.jpg', 'X-búrguer com fritas'], ['/fotos-cardapio/batata-frita.jpg', 'Batata frita'], ['/fotos-cardapio/brownie.jpg', 'Brownie']]
const MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024
const PRODUCT_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
function emptyProductForm() { return { name: '', description: '', category: 'Lanches', price: '', stock: '0', imagePath: '', imageBase64: '', imagePreview: '', imageChanged: false } }
function productFormFromProduct(product) { return { name: product.name, description: product.description || '', category: product.category || 'Outros', price: (product.unitPriceCents / 100).toFixed(2).replace('.', ','), stock: String(product.stockQuantity || 0), imagePath: product.imagePath || '', imageBase64: '', imagePreview: product.imagePath || '', imageChanged: false } }
function ProductPhotoPreview({ source, alt }) {
  const [preview, setPreview] = useState(null)
  const needsAuth = source.startsWith('/api/')

  useEffect(() => {
    if (!needsAuth) return
    const controller = new AbortController()
    const token = sessionStorage.getItem('pedeCampusToken')
    let objectUrl
    async function loadPhoto() {
      try {
        const response = await fetch(source, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!response.ok) return
        const blob = await response.blob()
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setPreview({ source, objectUrl })
      } catch {
        // The editor remains usable if the previous photo cannot be loaded.
      }
    }
    loadPhoto()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [source, needsAuth])

  const src = needsAuth ? (preview?.source === source ? preview.objectUrl : '') : source
  return src
    ? <img className="company-product-photo__image" src={src} alt={alt} />
    : <div className="company-product-photo__empty" aria-hidden="true">Sem foto</div>
}

export function CompanyProducts() {
  const { products, setProducts, loading, error, reload, id } = useProducts()
  const [form, setForm] = useState(emptyProductForm)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const imageReadToken = useRef(0)

  async function save(event) {
    event.preventDefault()
    if (!id || saving || readingPhoto) return
    setSaving(true); setMessage('')
    const payload = { name: form.name.trim(), description: form.description.trim(), category: form.category, unitPriceCents: Math.round(Number(form.price.replace(',', '.')) * 100), stockQuantity: Number(form.stock) }
    if (form.imageBase64) payload.imageBase64 = form.imageBase64
    else if (!editing || form.imageChanged) payload.imagePath = form.imagePath || null
    try {
      if (editing) {
        await productRequest(`/api/estabelecimentos/${id}/produtos/${editing.productId}`, { method: 'PUT', body: JSON.stringify(payload) })
        setMessage('Produto atualizado.')
      } else {
        await productRequest(`/api/estabelecimentos/${id}/produtos`, { method: 'POST', body: JSON.stringify(payload) })
        setMessage('Produto cadastrado com sucesso.')
      }
      imageReadToken.current += 1; setForm(emptyProductForm()); setEditing(null); await reload()
    } catch (err) { setMessage(err.message) } finally { setSaving(false) }
  }

  function cancelPhotoRead() {
    imageReadToken.current += 1
    setReadingPhoto(false)
  }

  function startEdit(product) {
    cancelPhotoRead()
    setMessage('')
    setEditing(product)
    setForm(productFormFromProduct(product))
  }

  function choosePreset(imagePath) {
    cancelPhotoRead()
    setMessage('')
    setForm(current => ({ ...current, imagePath, imageBase64: '', imagePreview: imagePath, imageChanged: true }))
  }

  function chooseFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    cancelPhotoRead()
    if (file.type && !PRODUCT_IMAGE_TYPES.has(file.type)) {
      setMessage('Escolha uma imagem JPG, PNG ou WebP.')
      return
    }
    if (!file.size || file.size > MAX_PRODUCT_IMAGE_BYTES) {
      setMessage('Escolha uma foto válida de até 2 MB.')
      return
    }

    const token = imageReadToken.current
    const reader = new FileReader()
    setReadingPhoto(true)
    setMessage('')
    reader.onload = () => {
      if (token !== imageReadToken.current) return
      const result = String(reader.result || '')
      const imageBase64 = result.slice(result.indexOf(',') + 1)
      setForm(current => ({ ...current, imagePath: '', imageBase64, imagePreview: result, imageChanged: true }))
      setReadingPhoto(false)
    }
    reader.onerror = () => {
      if (token !== imageReadToken.current) return
      setMessage('Não foi possível ler a foto.')
      setReadingPhoto(false)
    }
    reader.readAsDataURL(file)
  }

  async function toggle(product) {
    try {
      await productRequest(`/api/estabelecimentos/${id}/produtos/${product.productId}/status`, { method: 'PATCH', body: JSON.stringify({ active: !product.active }) })
      setProducts((current) => current.map((item) => item.productId === product.productId ? { ...item, active: !item.active } : item))
    } catch (err) { setMessage(err.message) }
  }

  return (
    <CompanyLayout title="Produtos">
      <PageHeader title="Produtos" description="Cadastre e mantenha atualizado o cardápio do seu estabelecimento." action={<a className="company-primary" href="#/empresa/estoque">Ajustar estoque</a>} />
      <div className="company-products-layout">
        <form className="company-card company-product-form" onSubmit={save}>
          <h2>{editing ? 'Editar produto' : 'Novo produto'}</h2>
          <label>Nome do produto<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={100} /></label>
          <label>Descrição<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={255} /></label>
          <label>Categoria<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option>Lanches</option><option>Bebidas</option><option>Refeições</option><option>Sobremesas</option><option>Outros</option></select></label>
          <div className="company-product-photo-field">
            <span>Foto do produto</span>
            <div className="company-product-photo-picker">
              <ProductPhotoPreview key={form.imagePreview.startsWith('/api/') ? form.imagePreview : 'local'} source={form.imagePreview}
                alt={form.name ? `Foto de ${form.name}` : 'Prévia da foto do produto'} />
              <div className="company-product-photo-controls">
                <label className="company-cancel company-file-button">
                  Escolher foto
                  <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="product-photo-help"
                    onChange={chooseFile} disabled={saving} />
                </label>
                <button type="button" className="company-cancel" onClick={() => choosePreset('')}
                  disabled={saving || (!form.imagePreview && !readingPhoto)}>Remover foto</button>
              </div>
            </div>
            <small id="product-photo-help">JPG, PNG ou WebP até 2 MB.</small>
          </div>
          <label>Imagem predefinida
            <select value={PRODUCT_IMAGE_PRESETS.some(([path]) => path === form.imagePath) ? form.imagePath : ''} onChange={event => choosePreset(event.target.value)} disabled={saving}>
              <option value="">Selecione uma imagem predefinida</option>
              {PRODUCT_IMAGE_PRESETS.map(([path, label]) => <option key={path} value={path}>{label}</option>)}
            </select>
          </label>
          <div className="company-form-row"><label>Preço (R$)<input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="decimal" required /></label><label>Estoque inicial<input type="number" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} required disabled={Boolean(editing)} /></label></div>
          <button type="submit" className="company-primary" disabled={saving || readingPhoto}>{saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Cadastrar produto'}</button>
          {editing && <p className="company-muted">Altere a quantidade em <a href="#/empresa/estoque">Estoque</a>.</p>}
          {editing && <button type="button" className="company-cancel" disabled={saving} onClick={() => { cancelPhotoRead(); setEditing(null); setForm(emptyProductForm()); setMessage('') }}>Cancelar edição</button>}
          {message && <p className="company-muted" role="status">{message}</p>}
        </form>
        <section className="company-card">
          <div className="company-card__heading"><div><small>CATÁLOGO</small><h2>Seus produtos</h2></div><button type="button" className="company-cancel" onClick={reload}>Atualizar</button></div>
          {loading && <p className="company-muted">Carregando produtos…</p>}
          {error && <p className="company-error">{error}</p>}
          {!loading && !products.length && <p className="company-muted">Nenhum produto cadastrado.</p>}
          <div className="company-product-list">{products.map((product) => <article key={product.productId}><div><strong>{product.name}</strong><small>{product.category} · {(product.unitPriceCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} · Estoque: {product.stockQuantity}</small></div><span className={product.active ? 'company-active' : 'company-inactive'}>{product.active ? 'Ativo' : 'Inativo'}</span><button type="button" disabled={saving} onClick={() => startEdit(product)}>Editar</button><button type="button" onClick={() => toggle(product)}>{product.active ? 'Desativar' : 'Ativar'}</button></article>)}</div>
        </section>
      </div>
    </CompanyLayout>
  )
}

const MAX_STOCK_QUANTITY = 2147483647

export function CompanyInventory() {
  const { products, setProducts, loading, error, reload, id } = useProducts()
  const [drafts, setDrafts] = useState({})
  const [pending, setPending] = useState(null)
  const [notice, setNotice] = useState(null)

  function expiryValue(product) {
    return String(product.expiryDate || '').slice(0, 10)
  }

  function change(product, fields) {
    setDrafts(current => ({
      ...current,
      [product.productId]: {
        expectedQuantity: product.stockQuantity,
        ...current[product.productId],
        ...fields,
      },
    }))
  }

  function clearDraft(productId) {
    setDrafts(current => {
      const next = { ...current }
      delete next[productId]
      return next
    })
  }

  async function save(event, product, draft) {
    event.preventDefault()
    if (pending !== null || !draft) return

    const quantity = Number(draft.quantity ?? product.stockQuantity)
    if (draft.quantity === '' || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_STOCK_QUANTITY) {
      setNotice({ productId: product.productId, error: true, text: 'Informe uma quantidade inteira válida.' })
      return
    }

    setPending(product.productId)
    setNotice(null)
    try {
      const stock = await productRequest('/api/estabelecimentos/' + id + '/produtos/' + product.productId + '/estoque', {
        method: 'PATCH',
        body: JSON.stringify({
          quantity,
          expectedQuantity: draft.expectedQuantity,
          expiryDate: (draft.expiryDate ?? expiryValue(product)) || null,
        }),
      })
      setProducts(current => current.map(item => item.productId === product.productId
        ? { ...item, stockQuantity: stock.quantity, expiryDate: stock.expiryDate }
        : item))
      clearDraft(product.productId)
      setNotice({ productId: product.productId, text: 'Estoque salvo.' })
    } catch (cause) {
      if (cause.status === 409) {
        clearDraft(product.productId)
        await reload()
      }
      setNotice({ productId: product.productId, error: true, text: cause.message })
    } finally {
      setPending(null)
    }
  }

  return (
    <CompanyLayout title="Estoque">
      <PageHeader
        title="Estoque"
        description="Use + ou − para ajustar a quantidade por unidade. Você também pode digitar a quantidade e clicar em Salvar estoque."
        action={<button type="button" className="company-cancel" disabled={loading || pending !== null} onClick={reload}>Atualizar lista</button>}
      />
      <section className="company-card">
        <h2>Produtos, quantidades e validade</h2>
        {loading && <p className="company-muted" role="status">Carregando estoque…</p>}
        {error && <p className="company-error" role="alert">{error}</p>}
        <div className="company-inventory-list">
          {products.map(product => {
            const { productId, name, stockQuantity } = product
            const draft = drafts[productId]
            const quantity = draft?.quantity ?? String(stockQuantity)
            const expiryDate = draft?.expiryDate ?? expiryValue(product)
            const entered = Number(quantity)
            const count = quantity !== '' && Number.isInteger(entered) && entered >= 0 && entered <= MAX_STOCK_QUANTITY
              ? entered
              : stockQuantity
            const changed = quantity !== String(stockQuantity) || expiryDate !== expiryValue(product)
            const disabled = loading || pending === productId
            return (
              <form key={productId} className="company-inventory-row" onSubmit={event => save(event, product, draft)}>
                <div className="company-inventory-name">
                  <strong>{name}</strong>
                  <small>{product.category} · Estoque salvo: {stockQuantity}</small>
                </div>
                <div className="company-inventory-field">
                  <label htmlFor={'stock-quantity-' + productId}>Quantidade</label>
                  <div className="company-stock-stepper">
                    <button
                      type="button"
                      aria-label={'Diminuir estoque de ' + name}
                      disabled={disabled || count <= 0}
                      onClick={() => change(product, { quantity: String(count - 1) })}
                    >−</button>
                    <input
                      id={'stock-quantity-' + productId}
                      type="number"
                      min="0"
                      max={MAX_STOCK_QUANTITY}
                      step="1"
                      value={quantity}
                      disabled={disabled}
                      required
                      onChange={event => change(product, { quantity: event.target.value })}
                    />
                    <button
                      type="button"
                      aria-label={'Aumentar estoque de ' + name}
                      disabled={disabled || count >= MAX_STOCK_QUANTITY}
                      onClick={() => change(product, { quantity: String(count + 1) })}
                    >+</button>
                  </div>
                </div>
                <label className="company-inventory-field">
                  Data de validade
                  <input type="date" value={expiryDate} disabled={disabled} onChange={event => change(product, { expiryDate: event.target.value })} />
                </label>
                <button type="submit" className="company-primary" disabled={loading || pending !== null || !changed}>
                  {pending === productId ? 'Salvando…' : 'Salvar estoque'}
                </button>
                {notice?.productId === productId && (
                  <p className={notice.error ? 'company-error' : 'company-muted'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>
                )}
              </form>
            )
          })}
        </div>
        {!loading && !products.length && <p className="company-muted">Nenhum produto cadastrado.</p>}
      </section>
    </CompanyLayout>
  )
}

export function CompanyPromotions() {
  const id = companyId()
  const [promos, setPromos] = useState([])
  const [title, setTitle] = useState('')
  const [discount, setDiscount] = useState('10')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))
  const [message, setMessage] = useState('')
  async function reload() { try { const data = await productRequest(`/api/estabelecimentos/${id}/promocoes/gerenciamento`); setPromos(Array.isArray(data) ? data : []) } catch (err) { setMessage(err.message) } }
  useEffect(() => { if (id) reload() }, [id])
  async function add(event) { event.preventDefault(); setMessage(''); try { await productRequest(`/api/estabelecimentos/${id}/promocoes`, { method: 'POST', body: JSON.stringify({ title: title.trim(), discount: Number(discount), startDate, endDate }) }); setTitle(''); setMessage('Promoção cadastrada com sucesso.'); await reload() } catch (err) { setMessage(err.message) } }
  async function remove(promotionId) { try { await productRequest(`/api/estabelecimentos/${id}/promocoes/${promotionId}`, { method: 'DELETE' }); await reload() } catch (err) { setMessage(err.message) } }
  return <CompanyLayout title="Promoções"><PageHeader title="Promoções" description="Cadastre ofertas válidas para os clientes aplicarem aos pedidos." /><div className="company-products-layout"><form className="company-card company-product-form" onSubmit={add}><h2>Nova promoção</h2><label>Nome da oferta<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Combo do intervalo" required maxLength={100} /></label><label>Desconto (%)<input type="number" min="1" max="90" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} required /></label><label>Início da promoção<input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} required /></label><label>Fim da promoção<input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} required /></label><button className="company-primary">Criar promoção</button>{message && <p className="company-muted" role="status">{message}</p>}</form><section className="company-card"><h2>Ofertas cadastradas</h2>{!promos.length && <p className="company-muted">Nenhuma promoção criada.</p>}{promos.map(promo => <article className="company-promo-row" key={promo.promotionId}><div><small>{promo.discount}% OFF · {promo.active ? 'Ativa' : 'Inativa'}</small><strong>{promo.title}</strong><small>De {String(promo.startDate).slice(0,10)} até {String(promo.endDate).slice(0,10)}</small></div>{promo.active && <button type="button" onClick={() => remove(promo.promotionId)}>Desativar</button>}</article>)}</section></div></CompanyLayout>
}

function CompanyPaymentConnection() {
  const [config, setConfig] = useState(null)
  const [connecting, setConnecting] = useState(false)
  const [message, setMessage] = useState('')
  const [connectionResult] = useState(() => new URLSearchParams(window.location.search).get('mp_connection'))

  useEffect(() => {
    const controller = new AbortController()
    productRequest('/api/empresa/mercado-pago', { signal: controller.signal })
      .then(setConfig)
      .catch(cause => {
        if (!controller.signal.aborted && connectionResult) setMessage(cause.message)
      })
    return () => controller.abort()
  }, [connectionResult])

  useEffect(() => {
    if (!connectionResult) return
    const url = new URL(window.location.href)
    url.searchParams.delete('mp_connection')
    window.history.replaceState(window.history.state, '', url)
  }, [connectionResult])

  async function connect() {
    setConnecting(true)
    setMessage('')
    try {
      const data = await productRequest('/api/empresa/mercado-pago/conectar', { method: 'POST' })
      window.location.assign(data.authorizationUrl)
    } catch (cause) {
      setMessage(cause.message)
      setConnecting(false)
    }
  }

  if (!config?.available && !message && !connectionResult) return null

  const connectionError = connectionResult === 'conflict'
    ? 'Esta conta já está vinculada, ou a loja já usa outra conta do Mercado Pago.'
    : connectionResult === 'failed' ? 'Não foi possível autorizar o Mercado Pago. Tente conectar novamente.' : ''

  return (
    <section className="company-card">
      <h2>Recebimentos</h2>
      {config?.connected
        ? <p role="status">Mercado Pago conectado. Os meios de pagamento dependem da conta da loja.</p>
        : <p>Conecte a conta da loja no Mercado Pago para receber por Pix e cartão.</p>}
      {(message || connectionError) && <p className="company-error" role="alert">{message || connectionError}</p>}
      {config?.available && (
        <button type="button" className="company-primary" onClick={connect} disabled={connecting}>
          {connecting ? 'Conectando…' : config.connected ? 'Reconectar Mercado Pago' : 'Conectar Mercado Pago'}
        </button>
      )}
    </section>
  )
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
      <CompanyPaymentConnection />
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


export function CompanyLoyalty() {
  const { products, loading: productsLoading, error: productsError } = useProducts()
  const [config, setConfig] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    productRequest('/api/empresa/fidelidade', { signal: controller.signal })
      .then(setConfig)
      .catch(cause => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [])

  function change(property, value) {
    setConfig(current => ({ ...current, [property]: value }))
    setMessage('')
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const saved = await productRequest('/api/empresa/fidelidade', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: config.enabled,
          productId: config.productId ? Number(config.productId) : null,
          cost: config.cost ? Number(config.cost) : null,
        }),
      })
      setConfig(saved)
      setMessage('Programa de fidelidade atualizado.')
    } catch (cause) {
      setError(cause.message)
    } finally {
      setSaving(false)
    }
  }

  const options = products.filter(product => product.active !== false)
  const selected = options.find(product => product.productId === Number(config?.productId))

  return (
    <CompanyLayout title="Fidelidade">
      <PageHeader title="Fidelidade" description="Configure a recompensa que os clientes podem resgatar com os selos desta loja." />
      {(error || productsError) && <p className="company-error" role="alert">{error || productsError}</p>}
      {(!config || productsLoading) && !error && <p role="status">Carregando programa de fidelidade…</p>}
      {config && (
        <form className="company-card company-product-form" onSubmit={save}>
          <h2>Recompensa da loja</h2>
          <label>
            <span><input type="checkbox" checked={config.enabled} onChange={event => change('enabled', event.target.checked)} /> Ativar programa de fidelidade</span>
          </label>
          <label>
            Produto da recompensa
            <select value={config.productId ?? ''} onChange={event => change('productId', event.target.value)} required={config.enabled}>
              <option value="">Selecione um produto</option>
              {config.productId && !selected && <option value={config.productId} disabled>Produto indisponível</option>}
              {options.map(product => <option key={product.productId} value={product.productId}>{product.name}</option>)}
            </select>
          </label>
          <label>
            Custo em selos
            <input type="number" min="1" max="2147483647" step="1" value={config.cost ?? ''} onChange={event => change('cost', event.target.value)} required={config.enabled} />
          </label>
          <button type="submit" className="company-primary" disabled={saving || (config.enabled && !selected)}>
            {saving ? 'Salvando…' : 'Salvar fidelidade'}
          </button>
          {message && <p role="status">{message}</p>}
        </form>
      )}
    </CompanyLayout>
  )
}

export function CompanyOrdersPage() {
  return <CompanyLayout title="Pedidos"><CompanyOrderQueue /></CompanyLayout>
}
