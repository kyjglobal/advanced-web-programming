import type { readCart } from "@/lib/cart"
import { products } from "@/lib/products"

export type Product = (typeof products)[number]
export type Cart = ReturnType<typeof readCart>
export type CartAction =
  | { kind: "add" | "decrease" | "remove"; product: Product }
  | { kind: "clear" }

export function cartQuantity(cart: Cart | null, productId: string) {
  return cart?.items.find(item => item.id === productId)?.quantity ?? 0
}

export function previewCart(cart: Cart, pending: CartAction[]): Cart {
  const quantities = new Map(cart.items.map(item => [item.id, item.quantity]))
  for (const action of pending) {
    if (action.kind === "clear") {
      quantities.clear()
      continue
    }

    const id = action.product.id
    const quantity = quantities.get(id) ?? 0
    if (action.kind === "add") quantities.set(id, Math.min(quantity + 1, 99))
    if (action.kind === "decrease" && quantity > 1) quantities.set(id, quantity - 1)
    if (action.kind === "remove") quantities.delete(id)
  }

  const items = products.flatMap(product => {
    const quantity = quantities.get(product.id)
    return quantity ? [{ ...product, quantity, subtotal: product.price * quantity }] : []
  })
  return {
    currency: cart.currency,
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: items.reduce((sum, item) => sum + item.subtotal, 0),
  }
}
