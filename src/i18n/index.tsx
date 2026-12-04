import { vi, type Dict } from './vi'
import type { MovieType } from '../api/movies'

export type T = (key: keyof Dict, vars?: Record<string, string | number>) => string
export const t: T = (key, vars) => vi[key].replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? ''))
/** Giữ dạng hook để chỗ dùng không đổi; chỉ còn tiếng Việt nên không cần context. */
export const useT = () => ({ t })

/** Tiêu đề chính (tên Việt) và phụ (tên gốc, nếu khác). */
export function titles(m: { name: string; origin?: string; origin_name?: string }) {
  const origin = m.origin ?? m.origin_name ?? ''
  return { main: m.name, sub: origin && origin !== m.name ? origin : '' }
}

export const kindKey = (t: MovieType) => (t === 'series' ? 'kindSeries' : 'kindSingle') as keyof Dict

/** Ngày tương đối: "hôm qua", "tuần trước"... */
export function relativeDay(ts: number) {
  const days = Math.floor((Date.now() - ts) / 864e5)
  const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
  const s = days < 7 ? rtf.format(-days, 'day')
    : days < 30 ? rtf.format(-Math.floor(days / 7), 'week')
    : rtf.format(-Math.floor(days / 30), 'month')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function formatClock(sec: number) {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(r).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
