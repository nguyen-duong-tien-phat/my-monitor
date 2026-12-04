import { useSyncExternalStore } from 'react'
import type { Args } from '../hooks/useWatchTracker'

/** Thứ đang phát. Iframe sống ở PlayerHost (trên router) nên đổi trang không làm video tải lại. */
export interface Playing { src: string; to: string; track: Args }
export interface Rect { x: number; y: number; w: number; h: number }
interface State { playing: Playing | null; mini: boolean; rect: Rect | null; miniW: number; anim: boolean }

const KEY = 'my-monitor:mini-w'
export const MINI_MIN = 240
export const MINI_MAX = 640
export const clampW = (w: number) => Math.min(MINI_MAX, Math.max(MINI_MIN, Math.round(w)))
const savedW = () => { try { return +(localStorage.getItem(KEY) ?? 0) } catch { return 0 } }

let state: State = { playing: null, mini: false, rect: null, miniW: clampW(savedW() || 320), anim: false }
const listeners = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()) }

export const getPlayer = () => state
export const usePlayer = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, getPlayer)

// anim: bật trong lúc đổi giữa khung lớn và khung nhỏ để PlayerHost chạy transition (không bật khi kéo resize / cuộn)
let animTimer: ReturnType<typeof setTimeout>
const animate = (p: Partial<State>) => {
  set({ ...p, anim: true })
  clearTimeout(animTimer)
  animTimer = setTimeout(() => set({ anim: false }), 450)
}

/** Trang xem gọi mỗi khi tập đổi: phát tập này ở khung lớn. Cùng video đang phát thì giữ nguyên lớn/nhỏ. */
export function play(p: Playing) {
  if (state.playing?.src === p.src) return set({ playing: p })
  if (state.mini) animate({ playing: p, mini: false })
  else set({ playing: p, mini: false })
}
export const minimize = () => { if (state.playing && !state.mini) animate({ mini: true }) }
export const expand = () => { if (state.mini) animate({ mini: false }) }
export const closePlayer = () => set({ playing: null, mini: false })
/** Rời trang xem: đang thu nhỏ thì để phát tiếp, còn lại thì dừng hẳn. */
export const leaveWatch = () => { if (!state.mini) closePlayer() }
export const setRect = (rect: Rect | null) => set({ rect })
export function setMiniW(w: number, persist = false) {
  const miniW = clampW(w)
  set({ miniW })
  if (persist) try { localStorage.setItem(KEY, String(miniW)) } catch { /* private mode */ }
}
