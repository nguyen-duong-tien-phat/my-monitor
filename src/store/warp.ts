import { useSyncExternalStore } from 'react'

/** Đếm số chỗ đang cần hiệu ứng "uốn" (nhoè loang); về 0 thì bộ lọc SVG tự êm lại. */
let n = 0
const ls = new Set<() => void>()
const emit = () => ls.forEach((l) => l())

/** Báo một chỗ đang cần méo. Trả hàm nhả; gọi nhiều lần cũng chỉ nhả một lần. */
export function holdWarp() {
  n++; emit()
  let done = false
  return () => { if (!done) { done = true; n--; emit() } }
}

export const useWarpActive = () => useSyncExternalStore((l) => { ls.add(l); return () => { ls.delete(l) } }, () => n > 0)
