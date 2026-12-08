import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Header from '../components/Header'
import { PlayIcon } from '../components/Icons'
import { launchFlight } from '../components/flight'
import { formatClock, titles, useT } from '../i18n'
import { list } from '../api/movies'
import { unwatched, useLibrary } from '../store/library'

const MAX = 10, AUTO = 5000, FLY = 880, STEP = 62
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Slide {
  key: string
  to: string
  thumb: string
  backdrop: string
  main: string
  sub: string
  label: string
  cta: string
  progress: { sec: number; total: number } | null
}

export default function Home() {
  const { t } = useT()
  const lib = useLibrary()
  const latest = useQuery({ queryKey: ['list', 'phim-moi-cap-nhat', 1], queryFn: () => list('phim-moi-cap-nhat') })
  const items = latest.data?.items ?? []

  // Tối đa 10 phim: đang coi dở trước, rồi phim để coi sau, thiếu thì bù bằng phim mới cập nhật.
  const slides: Slide[] = []
  const seen = new Set<string>()
  const push = (s: Slide) => { if (slides.length < MAX && !seen.has(s.key)) { seen.add(s.key); slides.push(s) } }
  for (const r of lib.history.filter((h) => !h.done)) {
    push({
      key: r.slug, to: `/phim/${r.slug}/${r.ep}`, thumb: r.thumb, backdrop: r.backdrop || r.thumb, ...titles(r),
      label: r.type === 'series' ? t('heroResume', { ep: r.epName }) : t('heroResumeSingle'),
      cta: r.type === 'series' ? t('resumeEp', { ep: r.epName }) : t('resumeMovie'),
      progress: { sec: r.watchedSec, total: r.durationSec },
    })
  }
  for (const m of unwatched(lib)) {
    push({ key: m.slug, to: `/phim/${m.slug}`, thumb: m.thumb, backdrop: m.backdrop || m.thumb, ...titles(m), label: t('watchLater'), cta: t('watchNow'), progress: null })
  }
  for (const m of items) {
    const bd = typeof m.poster_url === 'string' && m.poster_url ? m.poster_url : m.thumb_url // API đôi khi trả {} cho poster_url
    push({ key: m.slug, to: `/phim/${m.slug}`, thumb: m.thumb_url, backdrop: bd, ...titles(m), label: t('heroNew'), cta: t('watchNow'), progress: null })
  }

  // Thứ tự hàng đợi: phần tử đầu là phim đang ở thẻ lớn, còn lại xếp thành stack bên phải.
  const [order, setOrder] = useState<string[]>([])
  const keys = slides.map((s) => s.key)
  const ord = [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))]
  const byKey = new Map(slides.map((s) => [s.key, s]))
  const hero = byKey.get(ord[0])
  const [out, setOut] = useState(-1) // vị trí (trong stack) của hàng đang bay sang thẻ lớn, -1 là đứng yên

  const card = useRef<HTMLAnchorElement>(null)
  const rows = useRef(new Map<string, HTMLElement>())
  const flight = useRef<{ els: HTMLImageElement[]; id: number }>({ els: [], id: 0 })

  /** Đưa phim ở vị trí p của stack ra thẻ lớn: poster hàng đó bay sang thẻ (chỉ dùng transform), xong mới đổi thứ tự. */
  const advance = (p: number) => {
    if (out >= 0 || p < 0 || p >= ord.length - 1) return
    const key = ord[p + 1]
    const img = rows.current.get(key)?.querySelector('img'), c = card.current
    const els: HTMLImageElement[] = []
    if (img && c && getComputedStyle(img).display !== 'none' && !reduced()) {
      const r = img.getBoundingClientRect(), b = c.getBoundingClientRect()
      const mk = (src: string, cls: string) => {
        const el = document.createElement('img')
        el.src = src
        el.className = cls
        Object.assign(el.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` })
        document.body.appendChild(el)
        els.push(el)
        return el
      }
      // phim mới: poster hàng được chọn bay sang thẻ lớn
      const inc = mk(img.currentSrc || img.src, 'hc-fly')
      inc.style.transform = `translate(${r.left - b.left}px, ${r.top - b.top}px) scale(${r.width / b.width}, ${r.height / b.height})`
      // phim cũ: bản sao poster thu nhỏ, bay xuống cuối stack rồi mờ dần (thẻ thật bên dưới giữ nguyên đến khi poster mới đáp, nên không bao giờ lộ nền trống)
      const tail = rows.current.get(ord[Math.min(ord.length - 1, 4)])?.querySelector('img')?.getBoundingClientRect()
      const cur = c.querySelector('img')
      const old = cur ? mk(cur.currentSrc || cur.src, 'hc-fly hc-away') : null
      inc.getBoundingClientRect()
      requestAnimationFrame(() => {
        inc.style.transition = `transform ${FLY - 30}ms cubic-bezier(.65,0,.25,1)`
        inc.style.transform = 'none'
        if (old && tail) {
          old.style.transition = `transform ${FLY - 30}ms cubic-bezier(.5,0,.3,1), opacity ${FLY - 30}ms ease-in`
          old.style.transform = `translate(${tail.left - b.left}px, ${tail.top - b.top}px) scale(${tail.width / b.width}, ${tail.height / b.height})`
          old.style.opacity = '0'
        }
      })
    }
    setOut(p)
    flight.current.els = els
    flight.current.id = window.setTimeout(() => {
      setOrder([key, ...ord.slice(1).filter((k) => k !== key), ord[0]])
      setOut(-1)
      window.setTimeout(() => els.forEach((e) => e.remove()), 120)
      flight.current.els = []
    }, els.length ? FLY : 0)
  }

  // Tự chạy: mỗi 5s phim đầu stack bay ra thẻ lớn, phim cũ xuống cuối stack (vòng lặp vô hạn).
  useEffect(() => {
    if (out >= 0 || ord.length < 2 || reduced()) return
    const id = window.setTimeout(() => advance(0), AUTO)
    return () => clearTimeout(id)
  })
  useEffect(() => () => { clearTimeout(flight.current.id); flight.current.els.forEach((e) => e.remove()) }, [])

  // Nền: ảnh ngang làm mờ mạnh (chỉ lấy màu, không bao giờ thấy vỡ nét); ảnh cũ nằm dưới đến khi ảnh mới hiện hẳn.
  const [under, setUnder] = useState('')
  const bg = hero?.backdrop ?? ''
  useEffect(() => { const id = setTimeout(() => setUnder(bg), 1000); return () => clearTimeout(id) }, [bg])

  return (
    <div className="hero">
      {under && under !== bg && <img className="hero-bg" src={under} alt="" style={{ animation: 'none' }} />}
      {hero && <img key={bg} className="hero-bg" src={bg} alt="" />}
      <div className="hero-shade" />
      <Header />
      <main className="hero-main">
        {hero ? (
          <>
            <section className={`hc${out >= 0 ? ' leaving' : ''}`} aria-label={t('heroResumeSingle')}>
              <Link to={hero.to} className="hc-art" ref={card} tabIndex={-1} aria-hidden="true" onClick={(e) => launchFlight(e.currentTarget.querySelector('img'))}>
                <img src={hero.thumb} alt="" />
              </Link>
              <div className="hc-info" style={{ gridTemplateRows: out >= 0 ? '0fr' : '1fr' }}>
                <div>
                  <div className="hc-body">
                    <div className="hc-text">
                      <span className="hc-eyebrow">{hero.label}</span>
                      <h1 className="hc-title">{hero.main}</h1>
                      <span className="hc-meta">
                        {hero.progress && hero.progress.total > 0 ? `${formatClock(hero.progress.sec)} / ${formatClock(hero.progress.total)}` : hero.sub}
                      </span>
                    </div>
                    <Link to={hero.to} className="hc-play" aria-label={hero.cta} title={hero.cta}><PlayIcon size={18} /></Link>
                    {hero.progress && hero.progress.total > 0 && (
                      <div className="hc-bar"><i style={{ width: `${Math.min(100, (hero.progress.sec / hero.progress.total) * 100)}%` }} /></div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {ord.length > 1 && (
              <aside className="hs" aria-label={t('homeUpNext')}>
                <div className="hs-head">
                  <span className="eyebrow" style={{ color: 'var(--soft)' }}>{t('homeUpNext')}</span>
                  <Link to="/tim-kiem" className="hs-all">{t('seeAll')} →</Link>
                </div>
                <div className="hs-list">
                  {slides.map((s) => {
                    const idx = ord.indexOf(s.key), p = idx - 1
                    const gone = out >= 0 && p === out
                    const e = out >= 0 && p > out ? p - 1 : p
                    const vis = idx > 0 && e < 4
                    const style = idx === 0 ? { zIndex: 0, opacity: 0, pointerEvents: 'none' as const, transition: 'none' }
                      : gone ? { zIndex: 20, opacity: 0, transition: 'opacity .3s' }
                      : { zIndex: 10 - e, transform: `translateY(${e * STEP}px) scale(${1 - e * .07})`, opacity: vis ? 1 - e * .22 : 0, pointerEvents: vis ? 'auto' as const : 'none' as const }
                    return (
                      <button key={s.key} type="button" className="hs-row" style={style} tabIndex={vis ? 0 : -1}
                        ref={(el) => { if (el) rows.current.set(s.key, el); else rows.current.delete(s.key) }}
                        onClick={() => advance(ord.indexOf(s.key) - 1)}>
                        <img src={s.thumb} alt="" loading="lazy" />
                        <span><b>{s.main}</b><small>{s.label}</small></span>
                      </button>
                    )
                  })}
                </div>
              </aside>
            )}
          </>
        ) : (
          <p className="muted" role="status">{latest.isError ? t('error') : t('loading')}</p>
        )}
      </main>
    </div>
  )
}
