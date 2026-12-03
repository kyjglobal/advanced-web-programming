import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { products } from "./products"

let database: DatabaseSync | undefined

function getDatabase() {
  if (database) return database
  const directory = process.env.SHOP_CART_DATA_DIR ?? join(process.cwd(), "data")
  mkdirSync(directory, { recursive: true })
  const db = new DatabaseSync(join(directory, "shop.sqlite"))
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS cart_items (
      cart_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99),
      PRIMARY KEY (cart_id, product_id)
    );
  `)
  database = db
  return db
}

export function readCart(cartId?: string) {
  const rows = cartId ? getDatabase().prepare(
    "SELECT product_id, quantity FROM cart_items WHERE cart_id = ?"
  ).all(cartId) : []
  const quantities = new Map(rows.map(row => [row.product_id, Number(row.quantity)]))
  const items = products.flatMap(product => {
    const quantity = quantities.get(product.id)
    return quantity ? [{ ...product, quantity, subtotal: product.price * quantity }] : []
  })
  return {
    currency: "KRW",
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: items.reduce((sum, item) => sum + item.subtotal, 0),
  }
}

export function addItem(cartId: string, productId: string, quantity: number) {
  const result = getDatabase().prepare(`
    INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)
    ON CONFLICT(cart_id, product_id) DO UPDATE SET quantity = quantity + excluded.quantity
    WHERE quantity + excluded.quantity <= 99
  `).run(cartId, productId, quantity)
  return result.changes !== 0
}

export function setItemQuantity(cartId: string, productId: string, quantity: number) {
  const db = getDatabase()
  if (quantity === 0) {
    db.prepare("DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?").run(cartId, productId)
    return
  }
  db.prepare("UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND product_id = ?")
    .run(quantity, cartId, productId)
}

export function clearCart(cartId: string) {
  getDatabase().prepare("DELETE FROM cart_items WHERE cart_id = ?").run(cartId)
}
