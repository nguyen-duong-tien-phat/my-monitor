import { useSyncExternalStore } from 'react'

/** Trang kết quả đăng ký phân trang ở đây; Header vẽ thanh phân trang (nổi ở desktop, nằm trong thanh nav ở mobile). */
export interface PagerState {
  page: number; total: number; count: number; all: number; go: (p: number) => void
  /** cỡ trang đang dùng, các lựa chọn (đã cắt theo số kết quả) kèm số trang tương ứng, và hàm đổi cỡ */
  size: number; sizes: { n: number; pages: number }[]; setSize: (n: number) => void
}

let state: PagerState | null = null
const listeners = new Set<() => void>()
export const setPager = (s: PagerState | null) => { state = s; listeners.forEach((l) => l()) }
export const usePager = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, () => state)
