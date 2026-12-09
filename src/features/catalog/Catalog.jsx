import { useEffect, useState } from 'react'
import { useCart } from '../cart/useCart.js'
import { formatBRL } from '../cart/cartModel.js'
import { getCategoryLabel, isValidProduct, normalizeSearch, normalizeStock } from './catalogModel.js'
import { Icon, ProductVisual } from '../establishments/Wireframe.jsx'

const categories = ['Todos', 'Combos', 'Refeições', 'Lanches', 'Bebidas']
const visuals = { Combos: 'burger', Refeições: 'bowl', Lanches: 'snack', Bebidas: 'drink' }

function ProductCard({ product, onAdd }) {
  const label = getCategoryLabel(product.category)
  const [failedPhoto, setFailedPhoto] = useState(null)
  return (
    <article className="product-card">
      {product.imagePath && failedPhoto !== product.imagePath
        ? <img className="product-photo" src={product.imagePath} alt={'Foto de ' + product.name}
            loading="lazy" decoding="async" onError={() => setFailedPhoto(product.imagePath)} />
        : <ProductVisual kind={visuals[label] || 'bowl'} />}
      <div className="product-info">
        <div className="product-meta">
          <span><Icon name="star" size={13} />{label || product.category}</span>
          <span><Icon name="clock" size={13} />{product.stockQuantity > 0 ? 'Disponível' : 'Sem estoque'}</span>
        </div>
        <h3>{product.name}</h3>
        <p>{product.description}</p>
        <div className="product-footer">
          <strong>{formatBRL(product.unitPriceCents)}</strong>
          <button type="button" disabled={product.stockQuantity === 0} aria-label={`Adicionar ${product.name}`}
            onClick={() => onAdd(product)}>
            <Icon name="plus" size={19} />
          </button>
        </div>
      </div>
    </article>
  )
}

export default function Catalog({ companyId, companyName, search, category, onCategoryChange }) {
  const { addProduct } = useCart()
  const [catalog, setCatalog] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!companyId) return
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(`/api/estabelecimentos/${encodeURIComponent(companyId)}/produtos`, { signal: controller.signal })
        if (!response.ok) throw new Error('Não foi possível carregar o cardápio.')
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('Não foi possível carregar o cardápio.')
        if (controller.signal.aborted) return
        setCatalog({ attempt, products: data.filter((item) => isValidProduct(item, companyId)).map((item) => ({
          ...item,
          name: item.name.trim(),
          companyName: item.companyName.trim(),
          stockQuantity: normalizeStock(item.stockQuantity),
        })) })
      } catch (error) {
        if (!controller.signal.aborted) setCatalog({ attempt, error: error.message })
      }
    }
    load()
    return () => controller.abort()
  }, [companyId, attempt])

  const current = catalog?.attempt === attempt ? catalog : null
  const query = normalizeSearch(search)
  const matchCompany = normalizeSearch(companyName).includes(query)
  const visible = current?.products?.filter((product) => {
    const matchesText = !query || matchCompany || normalizeSearch(`${product.name} ${product.description}`).includes(query)
    return matchesText && (category === 'Todos' || getCategoryLabel(product.category) === category)
  })

  function handleAdd(product) {
    const result = addProduct(product)
    if (result === 'added') setAnnouncement(`${product.name} adicionado ao carrinho.`)
    else if (result === 'limit') setAnnouncement(`Limite de estoque atingido para ${product.name}.`)
    else if (result === 'different-company') setAnnouncement('O carrinho já contém produtos de outra empresa.')
    else setAnnouncement('Este produto não pode ser adicionado ao carrinho.')
  }

  return (
    <>
      <div className="category-tabs" role="group" aria-label="Categorias">
        {categories.map((name) => (
          <button key={name} className={category === name ? 'active' : undefined} type="button"
            aria-pressed={category === name} onClick={() => onCategoryChange(name)}>{name}</button>
        ))}
      </div>
      <p className="figma-sr-only" role="status">{announcement}</p>
      {announcement && <p className="figma-cart-message" aria-hidden="true">{announcement}</p>}
      {companyId && !current && <p className="figma-request" role="status">Carregando produtos…</p>}
      {current?.error && (
        <div className="figma-request" role="alert">
          <p>{current.error}</p><button className="text-button" type="button" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</button>
        </div>
      )}
      {current?.products?.length === 0 && <p className="figma-request">Nenhum produto disponível neste estabelecimento.</p>}
      {current?.products?.length > 0 && visible?.length === 0 && (
        <div className="figma-request"><h3>Nenhum item encontrado</h3><p>Tente buscar por outro nome ou categoria.</p></div>
      )}
      {visible?.length > 0 && (
        <div className="product-grid">
          {visible.map((product) => <ProductCard key={product.productId} product={product} onAdd={handleAdd} />)}
        </div>
      )}
      {visible?.some(product => product.imagePath?.startsWith('/fotos-cardapio/')) && (
        <a className="catalog-photo-credits" href="/fotos-cardapio/creditos.txt" target="_blank" rel="noreferrer">
          Imagens ilustrativas e créditos
        </a>
      )}
    </>
  )
}
