import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en } from './en'
import { vi, type Dict } from './vi'
import type { MovieType } from '../api/movies'

export type Lang = 'vi' | 'en'
const DICTS: Record<Lang, Dict> = { vi, en }
const KEY = 'my-monitor:lang'

const initial = (): Lang => {
  const saved = localStorage.getItem(KEY)
  if (saved === 'vi' || saved === 'en') return saved
  return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en'
}

export type T = (key: keyof Dict, vars?: Record<string, string | number>) => string
interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: T }
const I18n = createContext<Ctx>(null!)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState(initial)
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const setLang = useCallback((l: Lang) => { localStorage.setItem(KEY, l); setLangState(l) }, [])
  const t = useCallback<T>(
    (key, vars) => DICTS[lang][key].replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? '')),
    [lang],
  )
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <I18n.Provider value={value}>{children}</I18n.Provider>
}

export const useT = () => useContext(I18n)

/** Tiêu đề chính/phụ: EN ưu tiên tên gốc, VI ưu tiên tên Việt. */
export function titles(m: { name: string; origin?: string; origin_name?: string }, lang: Lang) {
  const origin = m.origin ?? m.origin_name ?? ''
  return lang === 'en' && origin && origin !== m.name
    ? { main: origin, sub: m.name }
    : { main: m.name, sub: origin && origin !== m.name ? origin : '' }
}

export const kindKey = (t: MovieType) => (t === 'series' ? 'kindSeries' : 'kindSingle') as keyof Dict

/** Ngày tương đối theo locale: "hôm qua" / "yesterday". */
export function relativeDay(ts: number, lang: Lang) {
  const days = Math.floor((Date.now() - ts) / 864e5)
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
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
