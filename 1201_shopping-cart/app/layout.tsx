import type { Metadata } from "next"
import type { ReactNode } from "react"
import "./shop.css"

export const metadata: Metadata = {
  title: "장바구니 실습 | 상품과 장바구니",
  description: "일상에서 쓰는 문구와 생활용품을 둘러보고 장바구니에 담아보세요.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ko"><body>{children}</body></html>
}
