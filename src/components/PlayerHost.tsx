import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloseIcon, ExpandIcon } from './Icons'
import { formatClock, titles, useT } from '../i18n'
import { useWatchTracker } from '../hooks/useWatchTracker'
import { useLibrary } from '../store/library'
import { closePlayer, expand, getPlayer, setCinema, setMiniW, setRect, usePlayer } from '../store/player'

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
  const { playing, mini, rect, miniW, anim, cinema } = usePlayer()
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })
  const { history } = useLibrary()
  const { t } = useT()
  const cinemaOn = !!playing && !mini && cinema
  useEffect(() => {
    if (!cinemaOn) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setCinema(false) }
    document.documentElement.classList.add('cinema-on')
    document.addEventListener('keydown', key)
    return () => { document.documentElement.classList.remove('cinema-on'); document.removeEventListener('keydown', key) }
  }, [cinemaOn])
  const drag = useRef<{ x: number; y: number; w: number } | null>(null)
  // Tracker nằm ở đây để vẫn đếm giờ khi khung đã thu nhỏ.
  useWatchTracker(playing?.track ?? null)
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const docked = !!playing && mini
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
  // Mobile (≤640px): khung nhỏ là ô 72×40 nằm trong thẻ .mini-card (xem styles.css), phía trên thanh tab.
  const corner = vp.w <= 640 ? { left: 21, top: vp.h - 127, width: 72, height: 40 } : { left: vp.w - 24 - cw, top: vp.h - 24 - ch, width: cw, height: ch }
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
  const onKey = (e: React.KeyboardEvent) => {
    const dir = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key]
    if (dir) { e.preventDefault(); setMiniW(miniW + dir * 40, true) }
  }

  const sub = `${entry.type === 'series' ? `${t('episodeN', { n: ep.name })} · ` : ''}~${formatClock(sec)}${durationSec ? ` / ${formatClock(durationSec)}` : ''}`
  return (
    <>
    {!mini && <div className={`cinema-dim${cinemaOn ? ' on' : ''}`} onClick={() => setCinema(false)} aria-hidden="true"><span>{t('cinemaHint')}</span></div>}
    <div className={`ph${mini ? ' mini' : ''}${anim ? ' anim' : ''}${cinemaOn ? ' cinema' : ''}`} style={style}>
      <iframe key={playing.src} src={playing.src} title={t('playerTitle', { name: title })}
        allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
      {mini && (
        <>
          <div className="mini-ctl mini-top">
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
        <button type="button" className="mc-btn" onClick={closePlayer} aria-label={t('close')} title={t('close')}><CloseIcon size={16} /></button>
      </div>
    )}
    </>
  )
}
