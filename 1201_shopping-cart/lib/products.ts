export const products = [
  { id: "notebook", name: "무지 노트", price: 3500 },
  { id: "pen", name: "검정 젤펜", price: 1500 },
  { id: "pouch", name: "캔버스 필통", price: 8000 },
  { id: "tumbler", name: "스텐 텀블러", price: 18000 },
  { id: "sticky-notes", name: "노란 점착 메모지", price: 2400 },
  { id: "scissors", name: "스테인리스 가위", price: 4900 },
  { id: "ruler", name: "알루미늄 자 15cm", price: 3200 },
  { id: "masking-tape", name: "블루 마스킹 테이프", price: 2700 },
  { id: "highlighter", name: "하늘색 형광펜", price: 1900 },
]

export function findProduct(id: string) {
  return products.find(product => product.id === id)
}
