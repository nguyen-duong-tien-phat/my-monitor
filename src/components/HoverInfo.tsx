import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { detail, stripHtml } from '../api/movies'
import { titles, useT } from '../i18n'

const W = 300
const GAP = 18

/** Popover thông tin phim đi theo con trỏ (desktop). Nội dung gọn: tên, meta, vài tag, 3 dòng mô tả; dữ liệu lấy từ cùng cache với trang xem. */
export default function HoverInfo({ slug, name, origin, x, y }: { slug: string; name: string; origin?: string; x: number; y: number }) {
  const { t } = useT()
  const q = useQuery({ queryKey: ['movie', slug], queryFn: () => detail(slug), staleTime: 5 * 60_000 })
  const m = q.data?.movie
  const ref = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Bật 1 nhịp sau khi có dữ liệu để phần thông tin giãn ra có animation (kể cả khi đã có cache).
  const [open, setOpen] = useState(false)
  useEffect(() => { if (!m) return; const r = requestAnimationFrame(() => setOpen(true)); return () => cancelAnimationFrame(r) }, [m])
  // Lật sang trái / lên trên khi sát mép màn hình.
  const left = x + GAP + W > innerWidth - 8 ? Math.max(8, x - GAP - W) : x + GAP
  const top = Math.max(8, Math.min(y + GAP, innerHeight - 8 - h))
  const title = titles({ name, origin })
  const dur = m?.time ? (/^\d+$/.test(m.time) ? t('minutes', { n: m.time }) : m.time) : null
  const eps = m?.type === 'series' && m.episode_total ? t('nEpisodes', { n: m.episode_total }) : null
  const meta = m ? [m.year || null, dur, eps].filter(Boolean).join(' · ') : ''
  const vote = m && +(m.tmdb?.vote_average ?? 0) > 0 ? m.tmdb.vote_average : null
  const tags = m ? [...m.category.slice(0, 3).map((c) => ({ ...c, k: 'genre' })), ...m.country.slice(0, 1).map((c) => ({ ...c, k: 'country' }))] : []
  const text = m?.content ? stripHtml(m.content) : ''
  return createPortal(
    <div ref={ref} className="hover-pop" style={{ left, top, width: W }} role="tooltip">
      <b>{title.main}</b>
      {title.sub && <small>{title.sub}</small>}
      <div className={`hp-more${open ? ' on' : ''}`}>
        <div>
          {(meta || vote) && <p className="hp-meta">{meta}{vote && <>{meta && ' · '}<span className="vote">★ {vote}</span></>}</p>}
          {tags.length > 0 && <div className="chips">{tags.map((c) => <span key={c.k + c.slug} className={`chip ${c.k} mini`}>{c.name}</span>)}</div>}
          {text && <p className="hp-text">{text}</p>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
