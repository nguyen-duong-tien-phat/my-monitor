import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Header from '../components/Header'
import { PlayIcon } from '../components/Icons'
import { launchFlight } from '../components/flight'
import { formatClock, titles, useT } from '../i18n'
import { list } from '../api/movies'
import { useLibrary } from '../store/library'

const MAX = 10, AUTO = 5000, FLY = 880, STEP = 62, ANCHOR = 2 * STEP, SCROLL = 3000 // intro: danh sách quay như guồng (nội dung trôi xuống, vòng lặp), nhanh dần tới mức nhoè rồi chậm lại dừng ở đầu, vừa tới đầu thì hàng đầu bay sang thẻ lớn
/** Tiến độ guồng 0..1 theo thời gian 0..1: chậm → rất nhanh (đỉnh ở khoảng 40%) → chậm dần tới dừng. */
const reel = (t: number) => (1 - Math.cos(Math.PI * t ** .75)) / 2
const wrap = (x: number, n: number) => ((x + 2) % n + n) % n - 2 // đưa vị trí hàng về khoảng [-2, n-2): hàng trôi quá đáy (ô âm = "đã qua") thì quay lại từ trên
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
  const latest = useQuery({ queryKey: ['list', 'phim-chieu-rap', 1], queryFn: () => list('phim-chieu-rap') })
  const items = latest.data?.items ?? []

  // Tối đa 10 phim: đang coi dở trước, rồi phim rạp mới cập nhật.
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
  const [fresh, setFresh] = useState('') // phim cũ vừa thu nhỏ xuống danh sách: hàng của nó mở rộng từ ảnh thu nhỏ ra thành đủ info
  const [out, setOut] = useState(-1) // vị trí (trong stack) của hàng đang bay sang thẻ lớn, -1 là đứng yên
  // Intro mỗi lần mở trang: thẻ lớn ẩn, cả danh sách (kể cả phim đầu) trượt từ dưới lên; lên tới đầu thì hàng đầu bay sang thẻ lớn đúng như vòng lặp.
  const [intro, setIntro] = useState(!reduced())
  const [tm, setTm] = useState(0) // thời gian cuộn intro 0..1
  const base = intro ? 0 : 1 // chỉ số trong `ord` của hàng đầu stack

  const wheelAt = useRef(0)
  const swipe = useRef<number | null>(null)
  const card = useRef<HTMLAnchorElement>(null)
  const rows = useRef(new Map<string, HTMLElement>())
  const flight = useRef<{ els: HTMLImageElement[]; id: number }>({ els: [], id: 0 })

  /** Đưa phim ở vị trí p của stack ra thẻ lớn: poster hàng đó bay sang thẻ (chỉ dùng transform), xong mới đổi thứ tự. */
  const advance = (p: number) => {
    if (out >= 0 || p < 0 || p >= ord.length - base) return
    const key = ord[p + base]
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
      // phim cũ sẽ nằm ở ô cuối của danh sách sau khi đổi: "đã qua" ô 1 (dưới ô 0) nếu danh sách đủ dài, không thì ô sắp tới cuối
      const row0 = rows.current.get(ord[base]), r0 = row0?.querySelector('img')?.getBoundingClientRect(), R0 = row0?.getBoundingClientRect()
      const so = ord.length - 2, sOld = so < 3 ? so : -1, scOld = 1 - Math.abs(sOld) * .07
      // hàng được scale quanh tâm của nó: đổi tọa độ ảnh về ô đích rồi co lại quanh tâm ô đích
      const cx = R0 ? R0.left + R0.width / 2 : 0, cy = R0 ? R0.top + R0.height / 2 : 0
      const tail = r0 && { left: cx + (r0.left - cx) * scOld, top: cy - sOld * STEP + (r0.top - cy) * scOld, width: r0.width * scOld, height: r0.height * scOld }
      const cur = intro ? null : c.querySelector('img') // intro: thẻ lớn còn trống nên không có phim cũ bay đi
      const old = cur ? mk(cur.currentSrc || cur.src, 'hc-fly hc-away') : null
      inc.getBoundingClientRect()
      requestAnimationFrame(() => {
        inc.style.transition = `transform ${FLY - 30}ms cubic-bezier(.65,0,.25,1)`
        inc.style.transform = 'none'
        if (old && tail) {
          old.style.transition = `transform ${FLY - 30}ms cubic-bezier(.5,0,.3,1), opacity ${FLY - 30}ms ease-out`
          old.style.transform = `translate(${tail.left - b.left}px, ${tail.top - b.top}px) scale(${tail.width / b.width}, ${tail.height / b.height})`
          old.style.opacity = String(sOld >= 0 ? 1 - sOld * .22 : .6)
        }
      })
    }
    setOut(p)
    flight.current.els = els
    flight.current.id = window.setTimeout(() => {
      if (!intro) { setOrder([key, ...ord.slice(1).filter((k) => k !== key), ord[0]]); if (els.length > 1) { setFresh(ord[0]); window.setTimeout(() => setFresh(''), 900) } }
      setIntro(false)
      setOut(-1)
      // bản sao bỏ sau 40ms: thẻ thật đã có, còn hàng của phim cũ hiện ngay đúng chỗ ảnh thu nhỏ rồi mở rộng ra (class arrive)
      window.setTimeout(() => els.forEach((e) => e.remove()), 40)
      flight.current.els = []
    }, els.length ? FLY : 0)
  }

  // Tự chạy: mỗi 5s phim đầu stack bay ra thẻ lớn, phim cũ xuống cuối stack (vòng lặp vô hạn).
  // Đếm giờ bằng chính animation của viền tiến độ (.hc-prog, AUTO ms): rê chuột vào thẻ thì CSS tạm dừng, hết vòng thì onAnimationEnd chuyển phim.
  const auto = !intro && out < 0 && ord.length >= 2 && !reduced()
  // Chạy intro khi đã có ít nhất 2 phim (đợi danh sách mới cập nhật tải xong); chỉ có 1 phim thì bỏ intro.
  // Cuộn: các hàng nằm trên một dải dọc, dải trôi xuống từ lúc nhìn thấy cuối danh sách tới lúc hàng đầu nằm ở đầu stack (reel: chậm, nhanh dần tới nhoè, rồi chậm lại);
  // hàng nào ra khỏi cửa sổ 4 hàng thì mờ dần. Hết cuộn là bay luôn, không dừng giữa hai bước. setInterval (không rAF) để tab nền vẫn chạy.
  const ready = ord.length >= 2 && !latest.isPending // đợi danh sách phim mới tải xong: số hàng đổi giữa chừng sẽ làm cuộn bị giật lùi
  useEffect(() => {
    if (!intro) return
    if (!ready) { if (!latest.isPending) setIntro(false); return }
    const t0 = performance.now()
    let done = false
    const id = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - t0) / SCROLL)
      setTm(t)
      if (t >= 1 && !done) { done = true; clearInterval(id); advance(0) }
    }, 16)
    return () => clearInterval(id)
  }, [intro, ready, latest.isPending]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { clearTimeout(flight.current.id); flight.current.els.forEach((e) => e.remove()) }, [])

  // Nền: ảnh ngang làm mờ mạnh (chỉ lấy màu, không bao giờ thấy vỡ nét); ảnh cũ nằm dưới đến khi ảnh mới hiện hẳn.
  const [under, setUnder] = useState('')
  const bg = (out >= 0 ? byKey.get(ord[out + base]) : hero)?.backdrop ?? '' // phim mới bắt đầu bay lên thẻ là nền đổi luôn
  useEffect(() => { const id = setTimeout(() => setUnder(bg), 1000); return () => clearTimeout(id) }, [bg])

  return (
    <div className="hero">
      {under && under !== bg && <img className="hero-bg" src={under} alt="" style={{ animation: 'none' }} />}
      {hero && <img key={bg} className="hero-bg" src={bg} alt="" />}
      <div className="hero-shade" />
      <Header />
      <main className="hero-main" onWheel={(e) => { // desktop: lăn chuột = chuyển phim (advance tự bỏ qua khi đang bay)
        if (!intro && Math.abs(e.deltaY) > 20 && e.timeStamp - wheelAt.current > 400) { wheelAt.current = e.timeStamp; advance(0) }
      }} onTouchStart={(e) => { swipe.current = e.touches[0].clientY }} onTouchEnd={(e) => {
        // mobile: vuốt dọc (lên/xuống) = chuyển sang phim kế tiếp, như đợi hết vòng
        if (swipe.current != null && !intro && Math.abs(e.changedTouches[0].clientY - swipe.current) > 40) advance(0)
        swipe.current = null
      }}>
        {hero ? (
          <>
            <section className={`hc${out >= 0 ? ' leaving' : ''}`} style={intro ? { opacity: 0 } : undefined} aria-label={t('heroResumeSingle')}>
              <Link to={hero.to} className="hc-art" ref={card} tabIndex={-1} aria-hidden="true" onClick={(e) => launchFlight(e.currentTarget.querySelector('img'))}>
                <img src={hero.thumb} alt="" />
              </Link>
              {auto && hero && (
                <svg key={hero.key} className="hc-prog" aria-hidden="true"><rect pathLength={1} style={{ animationDuration: `${AUTO}ms` }} onAnimationEnd={() => advance(0)} /></svg>
              )}
              <div className={`hc-info${out >= 0 || intro ? ' shut' : ''}`}>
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
                  </div>
                </div>
              </div>
            </section>

            {ord.length > 1 && (
              <aside className="hs" aria-label={t('homeUpNext')}>
                <div className="hs-list" style={intro ? { clipPath: 'inset(0 -24px -140px -24px)' } : undefined}>
                  {slides.map((s) => {
                    const idx = ord.indexOf(s.key), p = idx - base
                    const gone = out >= 0 && p === out
                    // intro cuộn: vị trí thực (số hàng) = chỉ số - quãng còn phải cuộn; hàng nằm trên cửa sổ 3 hàng "sắp tới" thì mờ dần
                    const scrolling = intro && out < 0
                    // guồng: quay 2 vòng (cùng các phim đó, không thêm phim), hàng trôi quá đáy thì quay lại từ trên; cuối cùng r = 0 là đúng vị trí stack
                    const n = ord.length, D = n * 2, r = D * (1 - reel(tm))
                    const speed = scrolling ? Math.abs(reel(Math.min(1, tm + .01)) - reel(Math.max(0, tm - .01))) / .02 * D / (SCROLL / 1000) : 0 // hàng/giây
                    let e = scrolling ? wrap(p + r, n) : out >= 0 && p > out ? p - 1 : p
                    // ô có dấu: >= 0 là "sắp tới" xếp dần lên trên (gần nhất sát giữa), < 0 là "đã qua" xếp dần xuống dưới (chỉ 1 ô vừa xem; ô sau nó chỉ là chỗ để trượt ra rồi ẩn)
                    if (!scrolling && e >= 3 && n - 2 - e <= 2) e = -(n - 1 - e)
                    const past = e < 0
                    const vis = e >= -1 && e < 3 && idx >= base
                    const sc = 1 - Math.min(Math.abs(e), 3) * .07
                    const op = past ? Math.max(0, .6 - (-e - 1) * .25) : 1 - e * .22
                    const fade = e < 0 ? Math.max(0, 1 + e) : e <= 2 ? op : Math.max(0, (1 - 2 * .22) * (3 - e))
                    const y = ANCHOR - e * STEP
                    const style = p < 0 ? { zIndex: 0, opacity: 0, pointerEvents: 'none' as const, transition: 'none' }
                      : gone ? { zIndex: 20, opacity: 0, transition: 'opacity .3s' }
                      : scrolling ? { zIndex: Math.round(100 - e * 10), transform: `translateY(${y}px) scale(${sc})`, opacity: fade, pointerEvents: 'none' as const, transition: 'none', filter: speed > 1 ? `blur(${Math.min(5, speed / 3)}px)` : undefined }
                      : { zIndex: past ? 5 + e : 10 - e, transform: `translateY(${y}px) scale(${sc})`, opacity: vis ? op : 0, pointerEvents: vis && !intro ? 'auto' as const : 'none' as const, ...(s.key === fresh ? { transition: 'none' } : null) }
                    return (
                      <button key={s.key} type="button" className={`hs-row${p >= 0 && !gone && !scrolling && e < 0 ? ' past' : ''}${s.key === fresh ? ' arrive' : ''}`} style={style} tabIndex={vis ? 0 : -1}
                        ref={(el) => { if (el) rows.current.set(s.key, el); else rows.current.delete(s.key) }}
                        onClick={() => advance(ord.indexOf(s.key) - base)}>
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
