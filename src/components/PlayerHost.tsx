import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloseIcon, ExpandIcon, PlayIcon } from './Icons'
import { formatClock, titles, useT } from '../i18n'
import { useWatchTracker } from '../hooks/useWatchTracker'
import { useLibrary } from '../store/library'
import { holdWarp } from '../store/warp'
import { closePlayer, expand, getPlayer, setCinema, setMiniPos, setMiniW, setRect, start, usePlayer } from '../store/player'

/** Báo cho PlayerHost biết ô trống của trang xem nằm ở đâu để đặt iframe đè lên. */
export function useSlot(slot: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!slot) return
    let raf = 0
    const update = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = slot.getBoundingClientRect()
        // ô có thể bị co thấp hơn 16:9: đặt video vừa khung, căn giữa ngang
        const w = Math.min(r.width, (r.height * 16) / 9)
        setRect({ x: r.left + (r.width - w) / 2, y: r.top, w, h: (w * 9) / 16 })
      })
    }
    const ro = new ResizeObserver(update)
    ro.observe(slot)
    ro.observe(document.documentElement)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    update()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
      setRect(null)
    }
  }, [slot])
}

export default function PlayerHost() {
  const { playing, mini, rect, miniW, miniPos, anim, cinema, started, ended } = usePlayer()
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })
  const { history } = useLibrary()
  const { t } = useT()
  const cinemaOn = !!playing && !mini && cinema
  // Đổi tập (play() luôn đưa khung về ảnh bìa chờ bấm phát): khung phim nhoè loang ra (OUT, vẫn giữ tập cũ) → đổi sang tập mới khi còn nhoè (HOLD) → rõ lại (IN).
  // Lần đầu / đóng / đang thu nhỏ thì đổi ngay.
  const [shownSrc, setShownSrc] = useState(playing?.src)
  const [sw, setSw] = useState<'out' | 'wait' | 'in' | null>(null)
  const [oldStarted, setOldStarted] = useState(false)
  const src = playing?.src
  const lastStarted = useRef(started)
  useEffect(() => {
    if (src === shownSrc) return
    if (!shownSrc || !src || mini) { setShownSrc(src); return }
    const OUT = 280, HOLD = 80, IN = 380
    const release = holdWarp()
    setOldStarted(lastStarted.current); setSw('out')
    const ts = [
      setTimeout(() => { setSw('wait'); setShownSrc(src) }, OUT),
      setTimeout(() => setSw('in'), OUT + HOLD),
      setTimeout(() => { setSw(null); release() }, OUT + HOLD + IN),
    ]
    return () => { ts.forEach(clearTimeout); release() }
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { lastStarted.current = started }, [started])
  useEffect(() => {
    if (!cinemaOn) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setCinema(false) }
    document.documentElement.classList.add('cinema-on')
    document.addEventListener('keydown', key)
    return () => { document.documentElement.classList.remove('cinema-on'); document.removeEventListener('keydown', key) }
  }, [cinemaOn])
  const drag = useRef<{ x: number; y: number; w: number } | null>(null)
  const move = useRef<{ x: number; y: number; r: number; b: number } | null>(null)
  // Tracker nằm ở đây để vẫn đếm giờ khi khung đã thu nhỏ.
  // Mobile + thu nhỏ: chỉ hiện ảnh bìa, không phát (gỡ iframe, không đếm giờ xem).
  const thumbOnly = mini && vp.w <= 640
  // Thẻ mini luôn nằm ngay trên thanh nav; nav cao thêm khi có phân trang nên đo chiều cao nav theo từng khung hình (shortcut: vòng rAF đơn giản, nâng cấp bằng ResizeObserver nếu thấy tốn).
  const [miniB, setMiniB] = useState(78)
  useEffect(() => {
    if (!thumbOnly) return
    let raf = 0
    const tick = () => {
      const nav = document.querySelector('.header-right')
      if (nav) {
        const b = Math.round(nav.getBoundingClientRect().height) + 14 + 12 // 14 = nav cách đáy, 12 = khe giữa thẻ và nav
        setMiniB((p) => (p === b ? p : b))
        document.documentElement.style.setProperty('--mini-b', `${b}px`)
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => { cancelAnimationFrame(raf); document.documentElement.style.removeProperty('--mini-b') }
  }, [thumbOnly])
  useWatchTracker(started && !thumbOnly && !ended ? playing?.track ?? null : null)
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const docked = !!playing && mini
  // Desktop: mini nằm trong phần thân trang (dưới header) và né thanh phân trang; đo hai thứ đó mỗi khung hình khi mini đang hiện (shortcut: vòng rAF, nâng cấp bằng ResizeObserver nếu thấy tốn).
  const [bnd, setBnd] = useState({ hb: 0, pl: 0, pr: 0, pt: 0 })
  const desktopMini = docked && vp.w > 640
  useEffect(() => {
    if (!desktopMini) return
    let raf = 0
    const tick = () => {
      const hb = Math.round(document.querySelector('.header')?.getBoundingClientRect().bottom ?? 0)
      const pg = document.querySelector('.pager-wrap.open .pager-bar')?.getBoundingClientRect()
      const n = pg ? { hb, pl: Math.round(pg.left), pr: Math.round(pg.right), pt: Math.round(pg.top) } : { hb, pl: 0, pr: 0, pt: 0 }
      setBnd((p) => (p.hb === n.hb && p.pl === n.pl && p.pr === n.pr && p.pt === n.pt ? p : n))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [desktopMini])
  useEffect(() => {
    document.documentElement.classList.toggle('mini-on', docked)
    return () => document.documentElement.classList.remove('mini-on')
  }, [docked])
  if (!playing) return null

  const { entry, ep, durationSec } = playing.track
  const title = titles(entry).main
  const h = history.find((x) => x.slug === entry.slug && x.ep === ep.slug)
  const sec = h?.watchedSec ?? 0
  const pct = durationSec ? Math.min(100, (sec / durationSec) * 100) : 0
  // Cả hai chế độ đều đặt bằng left/top/width/height (px) để CSS transition nội suy được giữa khung lớn và khung nhỏ.
  const cw = Math.min(miniW, vp.w - 32)
  const ch = Math.round((cw * 9) / 16)
  // Mobile (≤640px): khung nhỏ là ô 80×45 nằm trong thẻ .mini-card (xem styles.css), phía trên thanh tab.
  // Vị trí desktop: kẹp trong thân trang (không đè header), và nếu chồng theo chiều ngang lên thanh phân trang thì nằm phía trên nó.
  const clampPos = (r: number, b: number) => {
    const rr = Math.min(Math.max(r, 8), Math.max(8, vp.w - cw - 8))
    const left = vp.w - rr - cw
    const minB = bnd.pr > bnd.pl && left < bnd.pr && left + cw > bnd.pl ? vp.h - bnd.pt + 12 : 8
    return { r: rr, b: Math.min(Math.max(b, minB), Math.max(minB, vp.h - ch - bnd.hb - 8)) }
  }
  const pos = clampPos(miniPos.r, miniPos.b)
  const corner = vp.w <= 640 ? { left: 21, top: vp.h - miniB - 56, width: 80, height: 45 } : { left: vp.w - pos.r - cw, top: vp.h - pos.b - ch, width: cw, height: ch }
  const tw = Math.min(vp.w - 32, ((vp.h - 32) * 16) / 9)
  const th = (tw * 9) / 16
  const style = mini ? corner
    : cinemaOn ? { left: (vp.w - tw) / 2, top: (vp.h - th) / 2, width: tw, height: th }
    : rect ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h }
    : anim ? corner : { ...corner, visibility: 'hidden' as const }

  const onGrip = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, w: miniW }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (d) setMiniW(d.w + Math.max(d.x - e.clientX, (d.y - e.clientY) * (16 / 9)))
  }
  const onUp = () => { drag.current = null; setMiniW(getPlayer().miniW, true) }
  const onDragDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('a, button, .mini-grip')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    move.current = { x: e.clientX, y: e.clientY, r: pos.r, b: pos.b }
  }
  const onDragMove = (e: React.PointerEvent) => {
    const d = move.current
    if (d) { const p = clampPos(d.r - (e.clientX - d.x), d.b - (e.clientY - d.y)); setMiniPos(p.r, p.b) }
  }
  const onDragUp = () => { if (move.current) { move.current = null; const p = getPlayer().miniPos; setMiniPos(p.r, p.b, true) } }
  const onKey = (e: React.KeyboardEvent) => {
    const dir = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key]
    if (dir) { e.preventDefault(); setMiniW(miniW + dir * 40, true) }
  }

  const sub = `${entry.type === 'series' ? `${t('episodeN', { n: ep.name })} · ` : ''}~${formatClock(sec)}${durationSec ? ` / ${formatClock(durationSec)}` : ''}`
  return (
    <>
    {!mini && <div className={`cinema-dim${cinemaOn ? ' on' : ''}`} onClick={() => setCinema(false)} aria-hidden="true"><span>{t('cinemaHint')}</span></div>}
    <div className={`ph${mini ? ' mini' : ''}${anim ? ' anim' : ''}${cinemaOn ? ' cinema' : ''}${sw ? ` sw-${sw}` : ''}`} style={style}>
      {ended ? (
        <div className="ph-end" style={{ backgroundImage: `url(${entry.backdrop || entry.thumb})` }}>
          <div>
            <b>{t('endTitle')}</b>
            <p>{t('endHint')}</p>
            <Link to="/tim-kiem" className="btn primary" onClick={closePlayer}>{t('findNew')}</Link>
          </div>
        </div>
      ) : thumbOnly ? (
        <div className="ph-thumb" style={{ backgroundImage: `url(${entry.backdrop || entry.thumb})` }} />
      ) : (sw === 'out' ? oldStarted : started) ? (
        <iframe key={shownSrc ?? playing.src} src={shownSrc ?? playing.src} title={t('playerTitle', { name: title })}
          allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
      ) : (
        <button type="button" className="ph-start" style={{ backgroundImage: `url(${entry.backdrop || entry.thumb})` }} onClick={start} aria-label={t('startPlay')}>
          <span><PlayIcon size={28} /></span>
        </button>
      )}
      {mini && (
        <>
          <div className="mini-ctl mini-top" onPointerDown={onDragDown} onPointerMove={onDragMove} onPointerUp={onDragUp}>
            <div className="mini-info">
              <b>{title}</b>
              <span>{sub}</span>
            </div>
            <Link to={playing.to} onClick={expand} className="mini-btn" aria-label={t('miniOpen')} title={t('miniOpen')}><ExpandIcon size={14} /></Link>
            <button type="button" className="mini-btn" onClick={closePlayer} aria-label={t('close')} title={t('close')}><CloseIcon size={12} /></button>
          </div>
          <div className="mini-ctl mini-bar"><i style={{ width: `${pct}%` }} /></div>
          <div className="mini-ctl mini-grip" role="separator" tabIndex={0} aria-label={t('miniResize')} title={t('miniResize')}
            onPointerDown={onGrip} onPointerMove={onMove} onPointerUp={onUp} onKeyDown={onKey} />
        </>
      )}
    </div>
    {mini && (
      <div className="mini-card">
        <Link to={playing.to} onClick={expand} className="mc-thumb" aria-label={t('miniOpen')}><span className="mc-bar"><i style={{ width: `${pct}%` }} /></span></Link>
        <Link to={playing.to} onClick={expand} className="mc-text"><b>{title}</b><span>{sub}</span></Link>
        <Link to={playing.to} onClick={expand} className="mc-btn" aria-label={t('miniOpen')} title={t('miniOpen')}><ExpandIcon size={18} /></Link>
        <button type="button" className="mc-btn" onClick={closePlayer} aria-label={t('close')} title={t('close')}><CloseIcon size={24} /></button>
      </div>
    )}
    </>
  )
}
