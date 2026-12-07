
import { useCallback, useMemo, useReducer, useRef, useState } from 'react'
import { CartContext } from './cartContext.js'
import { normalizeId } from './cartModel.js'

function getStock(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}

function transition(items, action) {
  if (action.type === 'add') {
    const { product } = action
    const stockQuantity = getStock(product.stockQuantity)

    if (!stockQuantity) {
      return { items, result: 'out-of-stock' }
    }

    if (
      items.length &&
      normalizeId(items[0].companyId) !== normalizeId(product.companyId)
    ) {
      return { items, result: 'different-company' }
    }

    const index = items.findIndex(
      (item) => normalizeId(item.productId) === normalizeId(product.productId)
    )

    if (index < 0) {
      return {
        items: [...items, { ...product, stockQuantity, quantity: 1 }],
        result: 'added',
      }
    }

    const item = items[index]

    if (item.quantity >= Math.min(stockQuantity, getStock(item.stockQuantity))) {
      return { items, result: 'limit' }
    }

    return {
      items: items.map((current, currentIndex) =>
        currentIndex === index
          ? {
              ...current,
              quantity: current.quantity + 1,
              stockQuantity,
            }
          : current
      ),
      result: 'added',
    }
  }

  if (action.type === 'increment') {
    const index = items.findIndex(
      (item) => normalizeId(item.productId) === normalizeId(action.productId)
    )

    if (index < 0) {
      return { items, result: 'incremented' }
    }

    if (items[index].quantity >= getStock(items[index].stockQuantity)) {
      return { items, result: 'limit' }
    }

    return {
      items: items.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ),
      result: 'incremented',
    }
  }

  if (action.type === 'decrement') {
    return {
      items: items.flatMap((item) => {
        if (normalizeId(item.productId) !== normalizeId(action.productId)) {
          return [item]
        }

        return item.quantity <= 1
          ? []
          : [{ ...item, quantity: item.quantity - 1 }]
      }),
      result: 'decremented',
    }
  }

  if (action.type === 'clear') {
    return { items: [], result: 'cleared' }
  }

  return { items, result: null }
}

function cartReducer(items, action) {
  return transition(items, action).items
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(cartReducer, [])
  const currentItems = useRef([])
  const [isOpen, setIsOpen] = useState(false)

  // Estado global da promoção selecionada
  const [selectedPromotion, setSelectedPromotion] = useState(null)

  const dispatchCartAction = useCallback((action) => {
    const result = transition(currentItems.current, action)

    if (result.items !== currentItems.current) {
      currentItems.current = result.items
      dispatch(action)
    }

    return result.result
  }, [])

  const addProduct = useCallback((product) => {
    if (
      !product ||
      !normalizeId(product.productId) ||
      typeof product.name !== 'string' ||
      !product.name.trim() ||
      typeof product.companyName !== 'string' ||
      !product.companyName.trim() ||
      !normalizeId(product.companyId) ||
      !Number.isSafeInteger(product.unitPriceCents) ||
      product.unitPriceCents < 0
    ) {
      return 'invalid'
    }

    return dispatchCartAction({ type: 'add', product })
  }, [dispatchCartAction])

  const incrementItem = useCallback(
    (productId) => dispatchCartAction({ type: 'increment', productId }),
    [dispatchCartAction]
  )

  const decrementItem = useCallback(
    (productId) => dispatchCartAction({ type: 'decrement', productId }),
    [dispatchCartAction]
  )

  const clearCart = useCallback(() => {
    const result = dispatchCartAction({ type: 'clear' })
    setSelectedPromotion(null)
    return result
  }, [dispatchCartAction])

  const openCart = useCallback(() => {
    setIsOpen(true)
  }, [])

  const closeCart = useCallback(() => {
    setIsOpen(false)
  }, [])

  const value = useMemo(() => ({
    items,

    unitCount: items.reduce(
      (sum, item) => sum + item.quantity,
      0
    ),

    totalCents: items.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0
    ),

    selectedPromotion,
    setSelectedPromotion,

    addProduct,
    incrementItem,
    decrementItem,
    clearCart,

    isOpen,
    openCart,
    closeCart,
  }), [
    items,
    selectedPromotion,
    addProduct,
    incrementItem,
    decrementItem,
    clearCart,
    isOpen,
    openCart,
    closeCart,
  ])

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  )
}
