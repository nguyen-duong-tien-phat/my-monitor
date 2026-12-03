import { useSyncExternalStore } from 'react'
import type { MovieType } from '../api/movies'

export interface Entry {
  slug: string
  name: string
  origin: string
  /** ảnh dọc */
  thumb: string
  /** ảnh ngang */
  backdrop: string
  type: MovieType
}
export interface Saved extends Entry { addedAt: number }
export interface Hist extends Entry {
  ep: string // slug tập, vd "tap-23"
  epName: string // "23"
  epTotal: number | null
  watchedSec: number
  durationSec: number
  done: boolean
  updatedAt: number
}
export interface Recent {
  keyword?: string
  base?: { kind: 'genre' | 'country' | 'list'; slug: string; label: string }
  type?: MovieType
}
export interface State { version: 1; saved: Saved[]; history: Hist[]; recent: Recent[] }

export const KEY = 'my-monitor:v1'
const MAX_RECENT = 8
const empty = (): State => ({ version: 1, saved: [], history: [], recent: [] })

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    // shortcut: chỉ có v1, khi đổi schema thì thêm bước migrate ở đây
    if (s?.version === 1) return { ...empty(), ...s }
  } catch { /* JSON hỏng → bắt đầu lại */ }
  return empty()
}

let state = load()
const listeners = new Set<() => void>()

function commit(next: State) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* đầy quota / chế độ riêng tư */ }
  listeners.forEach((l) => l())
}

/** Chỉ cho test: đọc lại từ localStorage. */
export function reload() { state = load(); listeners.forEach((l) => l()) }

export const getState = () => state
/** "Lưu mà chưa coi": phim đã lưu và chưa mở xem lần nào (đang xem / đã xem thì không nằm ở đây). */
export const unwatched = (s: State) => s.saved.filter((x) => !s.history.some((h) => h.slug === x.slug))
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useLibrary = () => useSyncExternalStore(subscribe, getState)

export function toggleSaved(e: Entry) {
  const has = state.saved.some((x) => x.slug === e.slug)
  commit({
    ...state,
    saved: has ? state.saved.filter((x) => x.slug !== e.slug) : [{ ...e, addedAt: Date.now() }, ...state.saved],
  })
}
export const removeSaved = (slug: string) =>
  commit({ ...state, saved: state.saved.filter((x) => x.slug !== slug) })

/** Ghi tiến độ; phim xem lại nằm đầu danh sách. */
export function upsertHistory(h: Omit<Hist, 'updatedAt'>) {
  commit({
    ...state,
    history: [{ ...h, updatedAt: Date.now() }, ...state.history.filter((x) => x.slug !== h.slug)],
  })
}
export const removeHistory = (slug: string) =>
  commit({ ...state, history: state.history.filter((x) => x.slug !== slug) })
export const clearHistory = () => commit({ ...state, history: [] })
export const clearDone = () => commit({ ...state, history: state.history.filter((x) => !x.done) })

export const removeRecent = (i: number) => commit({ ...state, recent: state.recent.filter((_, k) => k !== i) })
export const clearRecent = () => commit({ ...state, recent: [] })

export function addRecent(r: Recent) {
  if (!r.keyword && !r.base && !r.type) return
  const same = (x: Recent) => JSON.stringify(x) === JSON.stringify(r)
  commit({ ...state, recent: [r, ...state.recent.filter((x) => !same(x))].slice(0, MAX_RECENT) })
}
