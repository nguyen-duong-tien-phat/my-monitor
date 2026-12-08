import { useSyncExternalStore } from 'react'
import type { Args } from '../hooks/useWatchTracker'

/** Thứ đang phát. Iframe sống ở PlayerHost (trên router) nên đổi trang không làm video tải lại. */
export interface Playing { src: string; to: string; track: Args }
export interface Rect { x: number; y: number; w: number; h: number }
interface State { playing: Playing | null; mini: boolean; rect: Rect | null; miniW: number; miniPos: { r: number; b: number }; anim: boolean; cinema: boolean; started: boolean; ended: boolean }

const KEY = 'my-monitor:mini-w'
export const MINI_MIN = 240
export const MINI_MAX = 640
export const clampW = (w: number) => Math.min(MINI_MAX, Math.max(MINI_MIN, Math.round(w)))
const POS_KEY = 'my-monitor:mini-pos'
/** Vị trí mini ở desktop: khoảng cách tới mép phải / mép dưới màn hình (giữ nguyên khi đổi cỡ cửa sổ). */
const savedPos = () => { try { const p = JSON.parse(localStorage.getItem(POS_KEY) ?? ''); return typeof p.r === 'number' && typeof p.b === 'number' ? { r: p.r, b: p.b } : { r: 24, b: 24 } } catch { return { r: 24, b: 24 } } }
const savedW = () => { try { return +(localStorage.getItem(KEY) ?? 0) } catch { return 0 } }

let state: State = { playing: null, mini: false, rect: null, miniW: clampW(savedW() || 320), miniPos: savedPos(), anim: false, cinema: false, started: false, ended: false }
const listeners = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()) }

export const getPlayer = () => state
export const usePlayer = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, getPlayer)

// anim: bật trong lúc đổi giữa khung lớn và khung nhỏ để PlayerHost chạy transition (không bật khi kéo resize / cuộn)
let animTimer: ReturnType<typeof setTimeout>
const animate = (p: Partial<State>) => {
  set({ ...p, anim: true })
  clearTimeout(animTimer)
  animTimer = setTimeout(() => set({ anim: false }), 650)
}

/** Trang xem gọi mỗi khi tập đổi: phát tập này ở khung lớn. Cùng video đang phát thì giữ nguyên lớn/nhỏ. */
export function play(p: Playing) {
  if (state.playing?.src === p.src) return state.mini ? animate({ playing: p, mini: false }) : set({ playing: p }) // về lại trang xem từ trang khác: mini nở ra có transition
  // video mới luôn chờ người dùng bấm phát (không tự phát khi mở phim/đổi tập)
  if (state.mini) animate({ playing: p, mini: false, started: false, ended: false })
  else set({ playing: p, mini: false, started: false, ended: false })
}
export const minimize = () => { if (state.playing && !state.mini) animate({ mini: true, cinema: false }) }
export const expand = () => { if (state.mini) animate({ mini: false }) }
export const closePlayer = () => set({ playing: null, mini: false, cinema: false, started: false, ended: false })
export const start = () => set({ started: true, ended: false })
/** Hết tập cuối của phim đã ra đủ: gỡ khung phát, hiện màn "hết rồi, đi tìm phim mới". */
export const endPlayback = () => set({ ended: true })
/** Chế độ rạp: tối mọi thứ xung quanh, khung phát ra giữa màn hình. */
export const setCinema = (on: boolean) => { if (state.playing && !state.mini && state.cinema !== on) animate({ cinema: on }) }
/** Trang xem gọi khi mount; khi rời sang trang khác thì tự thu nhỏ video đang phát (hoãn 1 tick để StrictMode mount lại không bị thu nhỏ nhầm). */
let onWatch = false
export const enterWatch = () => {
  onWatch = true
  return () => { onWatch = false; setTimeout(() => { if (!onWatch) minimize() }, 0) }
}
export const setRect = (rect: Rect | null) => set({ rect })
export function setMiniPos(r: number, b: number, persist = false) {
  set({ miniPos: { r, b } })
  if (persist) try { localStorage.setItem(POS_KEY, JSON.stringify({ r, b })) } catch { /* private mode */ }
}
export function setMiniW(w: number, persist = false) {
  const miniW = clampW(w)
  set({ miniW })
  if (persist) try { localStorage.setItem(KEY, String(miniW)) } catch { /* private mode */ }
}
