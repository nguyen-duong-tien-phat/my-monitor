import { useSyncExternalStore } from 'react'
import type { MovieType } from '../api/movies'
import type { Recent } from './library'

/** Một hàng phim ở trang chủ tìm kiếm: bộ lọc nền (thể loại / quốc gia / danh sách) + loại phim. */
export interface ShelfCfg { id: string; base: NonNullable<Recent['base']>; type: MovieType | null; year: string | null }

const KEY = 'my-monitor:shelves'
const KINDS = ['genre', 'country', 'list']
export const DEFAULT_SHELVES: ShelfCfg[] = [
  { id: 'updated', base: { kind: 'list', slug: 'phim-moi-cap-nhat', label: '' }, type: null, year: null },
  { id: 'cinema', base: { kind: 'list', slug: 'phim-chieu-rap', label: '' }, type: null, year: null },
]

const valid = (s: unknown): s is ShelfCfg => {
  const x = s as ShelfCfg
  return !!x && typeof x.id === 'string' && KINDS.includes(x.base?.kind) && typeof x.base.slug === 'string' && typeof x.base.label === 'string'
    && (x.type === null || x.type === 'series' || x.type === 'single')
}
function load(): ShelfCfg[] {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (Array.isArray(s) && s.every(valid)) return s.map((x) => ({ ...x, year: typeof x.year === 'string' ? x.year : null })) // bản lưu cũ chưa có năm
  } catch { /* JSON hỏng → mặc định */ }
  return DEFAULT_SHELVES
}

let state = load()
const listeners = new Set<() => void>()
function commit(next: ShelfCfg[]) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* đầy quota / chế độ riêng tư */ }
  listeners.forEach((l) => l())
}

/** Chỉ cho test. */
export function reload() { state = load(); listeners.forEach((l) => l()) }
export const getShelves = () => state
export const useShelves = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, getShelves)

export const updateShelf = (id: string, patch: Partial<Omit<ShelfCfg, 'id'>>) =>
  commit(state.map((s) => (s.id === id ? { ...s, ...patch } : s)))
export const removeShelf = (id: string) => commit(state.filter((s) => s.id !== id))
/** Thêm hàng mới ở cuối với bộ lọc đã chọn. */
export function addShelf(base: ShelfCfg['base'], type: ShelfCfg['type'], year: ShelfCfg['year'] = null): string {
  const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
  commit([...state, { id, base, type, year }])
  return id
}
