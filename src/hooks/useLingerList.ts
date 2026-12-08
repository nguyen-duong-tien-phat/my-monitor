import { useEffect, useState } from 'react'

/** Danh sách có phần tử bị gỡ thì giữ nó thêm `ms` (đánh dấu `leaving`) để chạy animation thoát, rồi mới bỏ. Phần tử mới chèn lên đầu (`append`: xuống cuối). */
export function useLingerList<T>(items: T[], ms: number, keyOf: (i: T) => string, append = false) {
  const [list, setList] = useState(() => items.map((item) => ({ item, leaving: false })))
  const key = items.map(keyOf).join()
  useEffect(() => {
    const cur = new Map(items.map((i) => [keyOf(i), i]))
    setList((prev) => {
      const old = new Set(prev.map((p) => keyOf(p.item)))
      const added = items.filter((i) => !old.has(keyOf(i))).map((item) => ({ item, leaving: false }))
      const kept = prev.map((p) => (cur.has(keyOf(p.item)) ? { item: cur.get(keyOf(p.item))!, leaving: false } : { ...p, leaving: true }))
      return append ? [...kept, ...added] : [...added, ...kept]
    })
    const id = setTimeout(() => setList((prev) => prev.filter((p) => !p.leaving)), ms)
    return () => clearTimeout(id)
  }, [key, ms]) // eslint-disable-line react-hooks/exhaustive-deps
  return list
}
