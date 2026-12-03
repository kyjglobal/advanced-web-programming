import assert from "node:assert/strict"
import { fork } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm, rmdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"

const projectRoot = new URL("../", import.meta.url)
const emptyCart = { currency: "KRW", items: [], totalQuantity: 0, totalAmount: 0 }
const pen = { id: "pen", name: "검정 젤펜", price: 1500 }
const notebook = { id: "notebook", name: "무지 노트", price: 3500 }
let dataDirectory
let shop

async function startShop() {
  const child = fork(new URL("./next-test-server.mjs", import.meta.url), {
    cwd: projectRoot,
    env: { ...process.env, NODE_ENV: "production", SHOP_CART_DATA_DIR: dataDirectory },
    execArgv: [],
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  })
  let output = ""
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8")
    stream.on("data", chunk => { output = (output + chunk).slice(-6000) })
  }
  const closed = new Promise(resolve => child.once("close", resolve))
  const startup = new AbortController()

  async function stop() {
    if (child.pid && child.exitCode === null && child.signalCode === null) child.kill()
    await closed
  }

  try {
    const [{ port }] = await Promise.race([
      once(child, "message", { signal: AbortSignal.any([startup.signal, AbortSignal.timeout(20000)]) }),
      closed.then(() => { throw new Error("Next.js exited before listening.") }),
    ])
    assert.ok(Number.isInteger(port) && port > 0, "Expected an available local port")
    return { origin: `http://127.0.0.1:${port}`, stop }
  } catch (error) {
    await stop()
    throw new Error(`Could not start the test server.\n${output}`, { cause: error })
  } finally {
    startup.abort()
  }
}

before(async () => {
  dataDirectory = await mkdtemp(join(tmpdir(), "week14-cart-"))
  shop = await startShop()
})

after(async () => {
  await shop?.stop()
  if (!dataDirectory) return

  for (const filename of ["shop.sqlite", "shop.sqlite-journal", "shop.sqlite-wal", "shop.sqlite-shm"]) {
    await rm(join(dataDirectory, filename), { force: true })
  }
  await rmdir(dataDirectory)
})

function session(initialCookie = "") {
  let cookie = initialCookie

  return {
    get cookie() { return cookie },
    async request(path, { method = "GET", body, rawBody, status = 200 } = {}) {
      const headers = { accept: "application/json" }
      if (cookie) headers.cookie = cookie
      if (body !== undefined || rawBody !== undefined) headers["content-type"] = "application/json"

      const response = await fetch(shop.origin + path, {
        method,
        headers,
        body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
        signal: AbortSignal.timeout(10000),
      })
      const text = await response.text()
      assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 400)}`)
      assert.match(response.headers.get("content-type"), /^application\/json\b/)
      const issuedCookie = response.headers.get("set-cookie")
      if (issuedCookie) cookie = issuedCookie.split(";", 1)[0]
      return { data: JSON.parse(text), headers: response.headers }
    },
  }
}

function updateCart(client, method, productId, quantity, status = 200) {
  return client.request("/api/cart", { method, body: { productId, quantity }, status })
}

test("홈 화면과 상품 목록 및 상세가 열린다", async () => {
  const home = await fetch(shop.origin, { signal: AbortSignal.timeout(10000) })
  assert.equal(home.status, 200)
  assert.match(await home.text(), /14주차 장바구니 실습/)

  const client = session()
  const { data: catalog } = await client.request("/api/products")
  assert.equal(catalog.currency, "KRW")
  assert.equal(new Set(catalog.products.map(product => product.id)).size, catalog.products.length)
  assert.ok(catalog.products.some(product => product.id === notebook.id))
  assert.deepEqual((await client.request("/api/products/pen")).data, { currency: "KRW", product: pen })
  await client.request("/api/products/not-in-catalog", { status: 404 })
})

test("쿠키가 없거나 잘못된 경우 빈 장바구니를 반환한다", async () => {
  for (const cookie of ["", "week14-cart=invalid"]) {
    const { data, headers } = await session(cookie).request("/api/cart")
    assert.deepEqual(data, emptyCart)
    assert.match(headers.get("cache-control"), /no-store/)
    assert.equal(headers.get("set-cookie"), null)
  }
})

test("담기와 수량 변경, 삭제 후의 수량과 합계를 계산한다", async () => {
  const client = session()
  const first = await updateCart(client, "POST", pen.id, 2)
  assert.deepEqual(first.data, {
    currency: "KRW",
    items: [{ ...pen, quantity: 2, subtotal: 3000 }],
    totalQuantity: 2,
    totalAmount: 3000,
  })
  assert.match(client.cookie, /^week14-cart=[0-9a-f-]{36}$/)
  for (const attribute of [/Path=\/api\/cart/i, /HttpOnly/i, /SameSite=Lax/i, /Max-Age=2592000/i]) {
    assert.match(first.headers.get("set-cookie"), attribute)
  }

  const repeated = await updateCart(client, "POST", pen.id, 2)
  assert.equal(repeated.data.totalAmount, 6000)
  assert.equal(repeated.headers.get("set-cookie"), null)
  assert.equal((await updateCart(client, "POST", notebook.id, 1)).data.totalAmount, 9500)

  const updated = (await updateCart(client, "PATCH", pen.id, 1)).data
  assert.equal(updated.totalQuantity, 2)
  assert.equal(updated.totalAmount, 5000)
  assert.deepEqual((await client.request("/api/cart")).data, updated)

  const removed = (await updateCart(client, "PATCH", pen.id, 0)).data
  assert.deepEqual(removed.items, [{ ...notebook, quantity: 1, subtotal: 3500 }])
  assert.equal(removed.totalAmount, 3500)
})

test("입력 오류와 수량 한도 오류를 처리한다", async () => {
  const client = session()
  await client.request("/api/cart", { method: "POST", rawBody: "{", status: 400 })
  await updateCart(client, "POST", pen.id, 0, 400)
  await updateCart(client, "PATCH", pen.id, 1.5, 400)
  await updateCart(client, "PATCH", pen.id, 100, 400)
  await updateCart(client, "POST", "not-in-catalog", 1, 404)
  await updateCart(client, "PATCH", "not-in-catalog", 1, 404)
  assert.equal(client.cookie, "")

  const full = (await updateCart(client, "POST", pen.id, 99)).data
  assert.equal(full.totalQuantity, 99)
  await updateCart(client, "POST", pen.id, 1, 409)
  assert.deepEqual((await client.request("/api/cart")).data, full)
})

test("서버 재시작 후 장바구니가 유지되고 전체 비우기는 현재 장바구니에만 적용된다", async () => {
  const first = session()
  const second = session()
  const firstCart = (await updateCart(first, "POST", notebook.id, 2)).data
  const secondCart = (await updateCart(second, "POST", pen.id, 1)).data
  assert.notEqual(first.cookie, second.cookie)

  await shop.stop()
  shop = await startShop()
  assert.deepEqual((await first.request("/api/cart")).data, firstCart)
  assert.deepEqual((await second.request("/api/cart")).data, secondCart)

  assert.deepEqual((await first.request("/api/cart", { method: "DELETE" })).data, emptyCart)
  assert.deepEqual((await first.request("/api/cart")).data, emptyCart)
  assert.deepEqual((await second.request("/api/cart")).data, secondCart)
})
