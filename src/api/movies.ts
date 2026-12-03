import { get } from './client'

export type MovieType = 'series' | 'single'

export interface Item {
  _id: number
  name: string
  origin_name: string
  slug: string
  /** Ảnh ngang (backdrop) */
  poster_url: string
  /** Ảnh dọc (poster) */
  thumb_url: string
  year: number
  tmdb: { type: 'tv' | 'movie' | null; vote_average?: string }
}

export interface Page {
  items: Item[]
  pagination: { totalItems: number; totalPages: number; currentPage: number }
}

export interface Term { _id: number; name: string; slug: string }

export interface Episode { name: string; slug: string; link_embed: string }
export interface Server { name: string; episodes: Episode[] }

export interface Movie {
  slug: string
  name: string
  origin_name: string
  content: string
  type: MovieType
  year: number
  /** phút / tập, API trả chuỗi như "86" hoặc "45 phút/tập" */
  time: string
  episode_total: string | null
  poster_url: string
  thumb_url: string
  actor: string[]
  director: string[]
  category: Term[]
  country: Term[]
  tmdb: { vote_average: string }
}

export const PER_PAGE = 24

/** Danh sách cố định của API (`danh-sach/{slug}`), không lọc thêm được ở server. */
export const LISTS = [
  { slug: 'phim-moi-cap-nhat', label: 'listUpdated' },
  { slug: 'subteam', label: 'listSubteam' },
  { slug: 'phim-chieu-rap', label: 'listCinema' },
] as const

const TMDB_TO_TYPE: Record<string, MovieType> = { tv: 'series', movie: 'single' }
export const itemType = (i: Item): MovieType | undefined => TMDB_TO_TYPE[i.tmdb?.type ?? '']

export const list = (slug: string, page = 1) =>
  get<Page>(`danh-sach/${slug}`, { page, limit: PER_PAGE })

export const search = (keyword: string, page = 1) =>
  get<Page>('tim-kiem', { keyword, page, limit: PER_PAGE })

export const byGenre = (slug: string, type: MovieType | undefined, page = 1) =>
  get<Page>(`the-loai/${slug}`, { type, page, limit: PER_PAGE })

export const byCountry = (slug: string, type: MovieType | undefined, page = 1) =>
  get<Page>(`quoc-gia/${slug}`, { type, page, limit: PER_PAGE })

export const genres = () => get<{ data: { items: Term[] } }>('the-loai').then((r) => r.data.items)
export const countries = () => get<{ data: { items: Term[] } }>('quoc-gia').then((r) => r.data.items)

interface RawDetail {
  status: boolean
  movie: Movie
  episodes: { server_name: string; server_data: Episode[] }[]
}

export async function detail(slug: string): Promise<{ movie: Movie; servers: Server[] }> {
  const r = await get<RawDetail>(`phim/${slug}`)
  if (!r.status || !r.movie) throw new Error('not found')
  const servers = (r.episodes ?? [])
    .map((s) => ({ name: s.server_name.replace(/\s+/g, ' ').trim(), episodes: s.server_data ?? [] }))
    .filter((s) => s.episodes.length)
  return { movie: r.movie, servers }
}

/** "86" | "45 phút/tập" | "1 giờ 30 phút" → giây (0 nếu không đọc được) */
export function durationSec(time: string | undefined): number {
  if (!time) return 0
  const h = /(\d+)\s*(giờ|h)/i.exec(time)
  const m = /(\d+)\s*(phút|min|m)?/i.exec(h ? time.slice(h.index + h[0].length) : time)
  return ((h ? +h[1] * 60 : 0) + (m ? +m[1] : 0)) * 60
}
