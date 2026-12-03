"use client"

import { useEffect, useRef, useState } from "react"
import { cartQuantity, previewCart, type Cart, type CartAction, type Product } from "./cart-preview"

const won = new Intl.NumberFormat("ko-KR")
const price = (value: number) => `${won.format(value)}원`
type QueuedAction = { action: CartAction; showFeedback: boolean }

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error ?? "요청을 처리하지 못했습니다.")
  }
  return response.json()
}

function messageOf(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message : "서버에 연결할 수 없습니다. 다시 시도해 주세요."
}

function ProductPhoto({ product, priority = false }: { product: Product; priority?: boolean }) {
  return <img className="photo" src={`/products/${product.id}.webp`} alt="" width={416} height={416} loading={priority ? "eager" : "lazy"} decoding="async" />
}

type IconName = "shopping-bag" | "shopping-cart" | "package" | "code" | "search" | "arrow-right" | "trash" | "check" | "plus" | "minus"

function Icon({ name }: { name: IconName }) {
  return <span className="icon" aria-hidden="true" style={{ maskImage: `url(/dashboard-icons/${name}.svg)` }} />
}

function AddButton({ ready, atLimit, confirmed = false, onAdd }: {
  ready: boolean
  atLimit: boolean
  confirmed?: boolean
  onAdd: () => void
}) {
  const label = atLimit ? "최대 수량" : "장바구니 담기"
  return (
    <button className="button add-button" aria-label={label} aria-disabled={!ready || atLimit}
      data-confirmed={confirmed || undefined} onClick={onAdd}>
      <span className="add-button-icon" aria-hidden="true" key={String(confirmed)}><Icon name={confirmed ? "check" : "plus"} /></span>
      <span>{confirmed ? "담았어요" : label}</span>
    </button>
  )
}

function saveAction(cart: Cart, action: CartAction) {
  if (action.kind === "clear") return api<Cart>("/api/cart", { method: "DELETE" })

  const productId = action.product.id
  const currentQuantity = cartQuantity(cart, productId)
  if (action.kind === "decrease" && currentQuantity <= 1) return Promise.resolve(cart)

  const quantity = action.kind === "add" ? 1 : action.kind === "remove" ? 0 : currentQuantity - 1
  return api<Cart>("/api/cart", {
    method: action.kind === "add" ? "POST" : "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId, quantity }),
  })
}

export default function ShopPage() {
  const [view, setView] = useState<"cart" | "products">("cart")
  const [query, setQuery] = useState("")
  const [catalog, setCatalog] = useState<Product[] | null>(null)
  const [cart, setCart] = useState<Cart | null>(null)
  const [catalogError, setCatalogError] = useState("")
  const [cartError, setCartError] = useState("")
  const [cartLoading, setCartLoading] = useState(true)
  const confirmedCart = useRef<Cart | null>(null)
  const pending = useRef<QueuedAction[]>([])
  const [confirmedProduct, setConfirmedProduct] = useState<string | null>(null)
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const detailRequest = useRef<AbortController | null>(null)
  const [detail, setDetail] = useState<Product | null>(null)
  const [detailError, setDetailError] = useState("")

  async function loadCatalog(signal?: AbortSignal) {
    setCatalogError("")
    try {
      const result = await api<{ products: Product[] }>("/api/products", { signal })
      if (!signal?.aborted) setCatalog(result.products)
    } catch (error) {
      if (!signal?.aborted) setCatalogError(messageOf(error))
    }
  }

  async function loadCart(signal?: AbortSignal) {
    setCartLoading(true)
    setCartError("")
    try {
      const result = await api<Cart>("/api/cart", { signal })
      if (!signal?.aborted) {
        confirmedCart.current = result
        setCart(result)
      }
    } catch (error) {
      if (!signal?.aborted) setCartError(messageOf(error))
    } finally {
      if (!signal?.aborted) setCartLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void loadCatalog(controller.signal)
    void loadCart(controller.signal)
    return () => {
      controller.abort()
      detailRequest.current?.abort()
      clearTimeout(feedbackTimer.current)
    }
  }, [])

  async function showDetail(product: Product) {
    detailRequest.current?.abort()
    const controller = new AbortController()
    detailRequest.current = controller
    setDetail(product)
    setDetailError("")
    dialog.current?.showModal()
    try {
      const result = await api<{ product: Product }>(`/api/products/${encodeURIComponent(product.id)}`, { signal: controller.signal })
      if (!controller.signal.aborted) setDetail(result.product)
    } catch (error) {
      if (!controller.signal.aborted) setDetailError(messageOf(error))
    }
  }

  async function saveQueue() {
    while (confirmedCart.current && pending.current.length) {
      const current = confirmedCart.current
      const { action, showFeedback } = pending.current[0]
      let saved = false
      try {
        confirmedCart.current = await saveAction(current, action)
        saved = true
      } catch (error) {
        confirmedCart.current = await api<Cart>("/api/cart").catch(() => current)
        setCartError(messageOf(error))
      }
      pending.current.shift()
      const remaining = pending.current.map(entry => entry.action)
      const updated = remaining.length ? previewCart(confirmedCart.current, remaining) : confirmedCart.current
      setCart(updated)
      if (saved && showFeedback && action.kind === "add" && cartQuantity(updated, action.product.id) > 0) {
        clearTimeout(feedbackTimer.current)
        setConfirmedProduct(action.product.id)
        feedbackTimer.current = setTimeout(() => setConfirmedProduct(null), 1200)
      }
    }
  }

  function changeCart(action: CartAction, showFeedback = false) {
    const current = confirmedCart.current
    if (!current) return false
    const queued = pending.current.map(entry => entry.action)
    const preview = previewCart(current, queued)
    if (action.kind !== "clear") {
      const quantity = cartQuantity(preview, action.product.id)
      if ((action.kind === "add" && quantity >= 99)
        || (action.kind === "decrease" && quantity <= 1)
        || (action.kind === "remove" && quantity === 0)) return false
    } else if (preview.items.length === 0) {
      return false
    }

    pending.current.push({ action, showFeedback })
    setCartError("")
    if (action.kind === "clear") setConfirmedProduct(null)
    if (action.kind === "remove") {
      setConfirmedProduct(productId => productId === action.product.id ? null : productId)
    }
    setCart(previewCart(current, [...queued, action]))
    if (pending.current.length === 1) void saveQueue()
    return true
  }

  function addProduct(product: Product, closeDetail = false) {
    if (changeCart({ kind: "add", product }, true) && closeDetail) dialog.current?.close()
  }

  const count = cart?.totalQuantity ?? 0
  const items = cart?.items ?? []
  const searchTerm = query.trim().toLocaleLowerCase("ko-KR")
  const visibleProducts = catalog?.filter(product =>
    product.name.toLocaleLowerCase("ko-KR").includes(searchTerm) || product.id.includes(searchTerm)
  )

  return (
    <div className="dashboard">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setView("cart")}>
          <span className="brand-mark"><Icon name="shopping-bag" /></span>
          장바구니 실습
        </button>
        <nav className="top-nav" aria-label="주 메뉴">
          <button type="button" aria-current={view === "products" ? "page" : undefined} onClick={() => setView("products")}>
            <Icon name="package" /><span>상품 목록</span>
          </button>
          <button type="button" aria-current={view === "cart" ? "page" : undefined} onClick={() => setView("cart")}>
            <Icon name="shopping-cart" /><span>장바구니</span>
          </button>
          <a href="/swagger.html"><Icon name="code" /><span>API 문서</span></a>
        </nav>
        <form className="search" role="search" onSubmit={event => { event.preventDefault(); setView("products") }}>
          <label className="sr-only" htmlFor="product-search">상품 검색</label>
          <input id="product-search" type="search" value={query} placeholder="상품 검색" onChange={event => setQuery(event.target.value)} />
          <button type="submit" aria-label="상품 검색"><Icon name="search" /></button>
        </form>
      </header>
      <div className="dashboard-body">
        <aside className="sidebar">
          <h2>쇼핑 메뉴</h2>
          <nav aria-label="사이드 메뉴">
            <button type="button" aria-current={view === "cart" ? "page" : undefined} onClick={() => setView("cart")}>
              <Icon name="shopping-cart" /> 장바구니
              <span className="side-count" key={count}>{count}</span>
            </button>
            <button type="button" aria-current={view === "products" ? "page" : undefined} onClick={() => setView("products")}>
              <Icon name="package" /> 전체 상품
            </button>
          </nav>
          <div className="sidebar-help">
            <Icon name="code" />
            <strong>장바구니 API</strong>
            <p>Swagger에서 상품 조회와 수량 변경을 실습할 수 있어요.</p>
            <a href="/swagger.html">API 문서 보기 <Icon name="arrow-right" /></a>
          </div>
        </aside>
        <main className="workspace">
          <div className="workspace-heading">
            <h1>14주차 장바구니 실습</h1>
          </div>
          <nav className="steps" aria-label="쇼핑 순서">
            <button type="button" aria-current={view === "products" ? "step" : undefined} onClick={() => setView("products")}>
              <span><Icon name="package" /></span> 상품 선택
            </button>
            <span className="step-connector" aria-hidden="true" />
            <button type="button" aria-current={view === "cart" ? "step" : undefined} onClick={() => setView("cart")}>
              <span><Icon name="shopping-cart" /></span> 장바구니 확인
            </button>
          </nav>

          {cartError && (
            <div className="feedback" role="alert">
              {cartError} {!cart && <button className="text-button" onClick={() => void loadCart()}>다시 시도</button>}
            </div>
          )}

          {view === "cart" ? (
            <section className="view-panel" key="cart" aria-labelledby="cart-title">
              <div className="section-title">
                <h2 id="cart-title">장바구니 목록 <span>{items.length}종</span></h2>
                {items.length > 0 && (
                  <button type="button" className="text-button clear-button" onClick={() => {
                    if (window.confirm("장바구니에 담긴 상품을 모두 비울까요?")) changeCart({ kind: "clear" })
                  }}>전체 비우기</button>
                )}
              </div>
              <div className="cart-frame">
                <table className="cart-table">
                  <caption className="sr-only">장바구니의 상품과 수량 및 금액</caption>
                  <thead>
                    <tr><th scope="col" className="row-index">번호</th><th scope="col">상품 정보</th><th scope="col" className="unit-price">단가</th><th scope="col">수량</th><th scope="col">소계</th><th scope="col"><span className="sr-only">삭제</span></th></tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr className="cart-item" key={item.id}>
                        <td className="row-index"><span>{index + 1}</span></td>
                        <th scope="row">
                          <button className="cart-product" type="button" onClick={() => void showDetail(item)}>
                            <ProductPhoto product={item} />
                            <span>{item.name}<small>{price(item.price)}</small></span>
                          </button>
                        </th>
                        <td className="unit-price">{price(item.price)}</td>
                        <td>
                          <div className="stepper" aria-label={`${item.name} 수량`} role="group">
                            <button aria-label={`${item.name} 수량 줄이기`} aria-disabled={item.quantity <= 1} onClick={() => changeCart({ kind: "decrease", product: item })}><Icon name="minus" /></button>
                            <span className="quantity-value" key={item.quantity}>{item.quantity}</span>
                            <button aria-label={`${item.name} 수량 늘리기`} aria-disabled={item.quantity >= 99} onClick={() => changeCart({ kind: "add", product: item })}><Icon name="plus" /></button>
                          </div>
                        </td>
                        <td className="subtotal">{price(item.subtotal)}</td>
                        <td><button className="remove-button" aria-label={`${item.name} 삭제`} onClick={() => changeCart({ kind: "remove", product: item })}><Icon name="trash" /></button></td>
                      </tr>
                    ))}
                    {items.length === 0 && (
                      <tr className="empty-row"><td colSpan={6}>
                        <div className="empty">
                          {!cart && cartLoading ? <p role="status">장바구니를 불러오는 중입니다.</p> : (
                            <><span className="empty-icon"><Icon name="shopping-cart" /></span>
                            <strong>{cart ? "장바구니가 비어 있어요." : "장바구니를 불러올 수 없어요."}</strong>
                            {cart && <p>상품 목록에서 원하는 상품을 담아보세요.</p>}</>
                          )}
                        </div>
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="cart-footer">
                <span className="footer-count">총 <strong>{count}개</strong></span>
                <div className="cart-total" aria-live="polite" aria-atomic="true">
                  <span>총 상품 금액</span><strong key={cart?.totalAmount ?? 0}>{price(cart?.totalAmount ?? 0)}</strong>
                </div>
                <button className="button primary-button" type="button" onClick={() => setView("products")}>
                  {count ? "상품 더 담기" : "상품 둘러보기"} <Icon name="arrow-right" />
                </button>
              </div>
            </section>
          ) : (
            <section className="view-panel" key="products" aria-labelledby="products-title">
              <div className="section-title">
                <h2 id="products-title">{searchTerm ? "검색 결과" : "전체 상품"} {visibleProducts && <span>{visibleProducts.length}종</span>}</h2>
                <button className="text-button" type="button" onClick={() => setView("cart")}>장바구니 보기 <span className="catalog-count" aria-live="polite">{count}</span></button>
              </div>
              {catalogError && <div className="feedback" role="alert">{catalogError} <button className="text-button" onClick={() => void loadCatalog()}>다시 시도</button></div>}
              {!catalog && !catalogError && <p role="status">상품을 불러오는 중입니다.</p>}
              {visibleProducts?.length === 0 && <p>{searchTerm ? "검색어와 일치하는 상품이 없습니다." : "등록된 상품이 없습니다."}</p>}
              <ul className="product-grid">
                {visibleProducts?.map((product, index) => (
                  <li className="product-card" key={product.id}>
                    <button className="photo-button" aria-label={`${product.name} 상세 보기`} onClick={() => void showDetail(product)}>
                      <ProductPhoto product={product} priority={index < 3} />
                    </button>
                    <div className="product-info">
                      <button className="product-name" onClick={() => void showDetail(product)}>{product.name}</button>
                      <strong>{price(product.price)}</strong>
                      <AddButton ready={Boolean(cart)} atLimit={cartQuantity(cart, product.id) >= 99}
                        confirmed={confirmedProduct === product.id} onAdd={() => addProduct(product)} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
      <dialog ref={dialog} className="detail" aria-labelledby="detail-title" onClose={() => detailRequest.current?.abort()}>
        <div className="detail-header">
          <h2 id="detail-title">{detail?.name ?? "상품 상세"}</h2>
          <button className="text-button" onClick={() => dialog.current?.close()}>닫기</button>
        </div>
        {detailError && <p className="feedback" role="alert">{detailError}</p>}
        {!detail && !detailError && <p role="status">상품 정보를 불러오는 중입니다.</p>}
        {detail && (
          <>
            <ProductPhoto product={detail} priority />
            <p className="detail-price">{price(detail.price)}</p>
            <AddButton ready={Boolean(cart)} atLimit={cartQuantity(cart, detail.id) >= 99}
              onAdd={() => addProduct(detail, true)} />
          </>
        )}
      </dialog>
    </div>
  )
}
