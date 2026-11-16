import { useEffect, useMemo, useState } from 'react'
import { useCart } from '../cart/useCart.js'
import { formatBRL } from '../cart/cartModel.js'
import { getCategoryLabel, isValidProduct, normalizeSearch, normalizeStock } from './catalogModel.js'
import './catalog.css'

const categories = ['Todos', 'Combos', 'Refeições', 'Lanches', 'Bebidas']

function Catalog({ companyId }) {
  const { addProduct, openCart, unitCount } = useCart()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Todos')
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    async function loadProducts() {
      setLoading(true)
      setError('')
      setProducts([])
      try {
        const response = await fetch(`/api/estabelecimentos/${encodeURIComponent(companyId)}/produtos`, { signal: controller.signal })
        if (!response.ok) {
          if (response.status === 400) throw new Error('O identificador da empresa é inválido.')
          if (response.status === 404) throw new Error('Empresa não encontrada.')
          throw new Error('Não foi possível carregar o catálogo. Tente novamente.')
        }
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('A resposta do catálogo é inválida.')
        setProducts(data.filter((product) => isValidProduct(product, companyId)).map((product) => ({
          ...product,
          name: product.name.trim(),
          companyName: product.companyName.trim(),
          stockQuantity: normalizeStock(product.stockQuantity),
        })))
      } catch (loadError) {
        if (loadError.name !== 'AbortError') setError(loadError.message || 'Não foi possível carregar o catálogo. Tente novamente.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    loadProducts()
    return () => controller.abort()
  }, [companyId])

  const visibleProducts = useMemo(() => {
    const query = normalizeSearch(search)
    return products.filter((product) => {
      const matchesText = !query || normalizeSearch(`${product.name} ${product.description}`).includes(query)
      const matchesCategory = category === 'Todos' || getCategoryLabel(product.category) === category
      return matchesText && matchesCategory
    })
  }, [products, search, category])

  const handleAdd = (product) => {
    const result = addProduct(product)
    if (result === 'added') setAnnouncement(`${product.name} adicionado ao carrinho.`)
    else if (result === 'limit') setAnnouncement(`Limite de estoque atingido para ${product.name}.`)
    else if (result === 'different-company') setAnnouncement('O carrinho já contém produtos de outra empresa.')
    else setAnnouncement('Este produto não pode ser adicionado ao carrinho.')
  }

  return (
    <main className="catalog" aria-labelledby="catalog-title">
      <header className="catalog__header">
        <div>
          <p className="catalog__eyebrow">Cardápio</p>
          <h1 id="catalog-title">{products[0]?.companyName || 'Cardápio'}</h1>
        </div>
        <button type="button" className="catalog__cart-button" onClick={openCart} aria-label={`Abrir carrinho, ${unitCount} ${unitCount === 1 ? 'item' : 'itens'}`}>
          Carrinho <span>{unitCount}</span>
        </button>
      </header>

      <div className="catalog__tools">
        <label className="catalog__search-label" htmlFor="catalog-search">Buscar no cardápio</label>
        <input id="catalog-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produtos" />
        <div className="catalog__categories" role="group" aria-label="Filtrar por categoria">
          {categories.map((item) => <button key={item} type="button" className={category === item ? 'is-active' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
      </div>

      <p className="catalog__announcement" role="status" aria-live="polite">{announcement}</p>
      {loading ? <p className="catalog__state" role="status">Carregando produtos…</p> : error ? <p className="catalog__state catalog__state--error" role="alert">{error}</p> : products.length === 0 ? <p className="catalog__state">Nenhum produto disponível neste estabelecimento.</p> : visibleProducts.length === 0 ? <p className="catalog__state">Nenhum produto corresponde à sua busca.</p> : (
        <ul className="catalog__grid" aria-label="Produtos">
          {visibleProducts.map((product) => (
            <li className="catalog-card" key={product.productId}>
              <div className="catalog-card__content">
                {getCategoryLabel(product.category) && <span className="catalog-card__category">{getCategoryLabel(product.category)}</span>}
                <h2>{product.name}</h2>
                <p>{product.description}</p>
              </div>
              <footer className="catalog-card__footer">
                <strong>{formatBRL(product.unitPriceCents)}</strong>
                <button type="button" disabled={product.stockQuantity === 0} onClick={() => handleAdd(product)}>{product.stockQuantity === 0 ? 'Indisponível' : 'Adicionar'}</button>
              </footer>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export default Catalog
