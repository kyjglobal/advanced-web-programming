import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { addItem, clearCart, readCart, setItemQuantity } from "@/lib/cart"
import { findProduct } from "@/lib/products"

const cookieName = "week14-cart"
const headers = { "Cache-Control": "private, no-store" }

function getCartId(request: NextRequest) {
  const value = request.cookies.get(cookieName)?.value
  return value && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value)
    ? value : undefined
}

export function GET(request: NextRequest) {
  return NextResponse.json(readCart(getCartId(request)), { headers })
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  if (typeof body?.productId !== "string" || !Number.isInteger(body.quantity)
      || body.quantity < 1 || body.quantity > 99) {
    return NextResponse.json({ error: "상품 ID와 1~99 사이의 정수 수량을 입력하세요." }, { status: 400 })
  }
  if (!findProduct(body.productId)) {
    return NextResponse.json({ error: "상품을 찾을 수 없습니다." }, { status: 404 })
  }
  const existingId = getCartId(request)
  const cartId = existingId ?? randomUUID()
  if (!addItem(cartId, body.productId, body.quantity)) {
    return NextResponse.json({ error: "한 상품은 최대 99개까지 담을 수 있습니다." }, { status: 409 })
  }
  const response = NextResponse.json(readCart(cartId), { headers })
  if (!existingId) {
    response.cookies.set(cookieName, cartId, {
      httpOnly: true, sameSite: "lax", path: "/api/cart", maxAge: 60 * 60 * 24 * 30,
      secure: request.nextUrl.protocol === "https:",
    })
  }
  return response
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null)
  if (typeof body?.productId !== "string" || !Number.isInteger(body.quantity)
      || body.quantity < 0 || body.quantity > 99) {
    return NextResponse.json({ error: "상품 ID와 0~99 사이의 정수 수량을 입력하세요." }, { status: 400 })
  }
  if (!findProduct(body.productId)) {
    return NextResponse.json({ error: "상품을 찾을 수 없습니다." }, { status: 404 })
  }

  const cartId = getCartId(request)
  if (cartId) setItemQuantity(cartId, body.productId, body.quantity)
  return NextResponse.json(readCart(cartId), { headers })
}

export function DELETE(request: NextRequest) {
  const cartId = getCartId(request)
  if (cartId) clearCart(cartId)
  return NextResponse.json(readCart(), { headers })
}
