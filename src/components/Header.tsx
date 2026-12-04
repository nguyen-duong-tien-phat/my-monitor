import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useT } from '../i18n'
import { HomeIcon, NextIcon, PlayIcon, PrevIcon, SearchIcon, UserIcon } from './Icons'
import { expand, usePlayer } from '../store/player'
import { usePager } from '../store/pager'
import type { ReactNode } from 'react'

interface Pill { x: number; w: number; on: boolean }
/** Mỗi trang tự render một Header mới, nên nhớ vị trí viên thuốc ở đây để nó trượt từ chỗ cũ sang chỗ mới. */
let last: Pill = { x: 0, w: 0, on: false }

/** Dãy số trang rút gọn, luôn tối đa 7 ô: 1 2 3 4 5 … N / 1 … c-1 c c+1 … N / 1 … N-4 … N */
function pageSeq(cur: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  if (cur <= 4) return [1, 2, 3, 4, 5, '…', total]
  if (cur >= total - 3) return [1, '…', total - 4, total - 3, total - 2, total - 1, total]
  return [1, '…', cur - 1, cur, cur + 1, '…', total]
}

/** Cho phần tử xuất hiện/biến mất có animation: `mounted` để render, `shown` bật class sau 2 khung hình (để transition chạy), `settled` khi đã xong hẳn. */
function useAppear(on: boolean, ms = 380) {
  const [mounted, setMounted] = useState(on)
  const [shown, setShown] = useState(false)
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (on) {
      setMounted(true)
      let b = 0
      const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setShown(true)) })
      const id = setTimeout(() => setSettled(true), ms + 50)
      return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); clearTimeout(id) }
    }
    setShown(false); setSettled(false)
    const id = setTimeout(() => setMounted(false), ms)
    return () => clearTimeout(id)
  }, [on, ms])
  return { mounted, shown, settled }
}

const ChevronUp = () => <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 15 6-6 6 6" /></svg>

function PagerBar() {
  const live = usePager()
  const { t } = useT()
  // Khi phân trang biến mất vẫn vẽ lại trạng thái cuối trong lúc chạy animation thoát.
  const [last, setLast] = useState(live)
  const { mounted, shown, settled } = useAppear(!!live)
  useEffect(() => { if (live) setLast(live) }, [live])
  const p = live ?? last
  const cur = p?.page ?? 1
  // Hướng đổi trang: số trang trượt ngang theo hướng đó (tới → trượt sang trái, lùi → sang phải).
  // Ghi hướng ngay khi render (không dùng effect) để các lần render lại sau đó không làm mất class animation.
  const prev = useRef(cur)
  const dirRef = useRef(0)
  if (prev.current !== cur) { dirRef.current = cur > prev.current ? 1 : -1; prev.current = cur }
  const dir = dirRef.current
  // Đóng menu cỡ trang khi bấm ra ngoài / Esc (không dùng onBlur: Safari không focus nút khi bấm nên menu đóng trước khi nhận click).
  useEffect(() => {
    const close = (e: Event) => {
      const d = document.querySelector<HTMLDetailsElement>('.pb-size[open]')
      if (d && !(e.target instanceof Node && d.contains(e.target))) d.open = false
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(e) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [])
  if (!p || !mounted) return null
  const { total } = p
  return (
    <div className={`pager-wrap${shown ? ' open' : ''}${settled ? ' settled' : ''}`}>
    <nav className="pager-bar" aria-label={t('pageOf', { p: cur, n: total })}>
      <button type="button" className="pb-arrow" disabled={cur <= 1} onClick={() => p.go(cur - 1)} aria-label={t('prevPage')}><PrevIcon size={20} /></button>
      <div className="pb-mid"><div key={cur} className={`pb-nums${dir ? (dir > 0 ? ' to-next' : ' to-prev') : ''}`}>
        {pageSeq(cur, total).map((n, i) => n === '…'
          ? <span key={`e${i}`} className="pb-dots" aria-hidden="true">…</span>
          : <button key={n} type="button" className={`pb-num${n === cur ? ' cur' : ''}`} aria-current={n === cur ? 'page' : undefined} aria-label={t('pageN', { n })} onClick={() => p.go(n)}>{n}</button>)}
      </div>
      <details className="pb-size">
        <summary aria-label={t('pageSizeLabel')} title={t('pagerTitle', { n: p.count, total: p.all })}><span><b>{p.count}</b> / {p.all}</span><ChevronUp /></summary>
        <div className="pb-menu" role="listbox" aria-label={t('pageSizeLabel')}>
          <div className="pb-menu-h">{t('pageSizeLabel')}</div>
          {p.sizes.map((o) => (
            <button key={o.n} type="button" role="option" aria-selected={o.n === p.size} className={o.n === p.size ? 'on' : ''}
              onClick={(e) => { e.currentTarget.closest('details')!.open = false; if (o.n !== p.size) p.setSize(o.n) }}>
              {o.n}<span>{t('nPages', { n: o.pages })}</span>
            </button>
          ))}
        </div>
      </details></div>
      <button type="button" className="pb-arrow" disabled={cur >= total} onClick={() => p.go(cur + 1)} aria-label={t('nextPage')}><NextIcon size={20} /></button>
    </nav>
    </div>
  )
}

/** `center`: nội dung chèn giữa logo và nav (ô tìm kiếm của trang Tìm phim, chỉ hiện ở desktop). `sub`: hàng cố định dưới thanh header (chip bộ lọc + số kết quả, chỉ desktop). */
export default function Header({ center, sub }: { center?: ReactNode; sub?: ReactNode }) {
  const { t, lang, setLang } = useT()
  const { pathname } = useLocation()
  // Kính chỉ hiện khi đã cuộn (có nội dung trôi dưới header); ở đầu trang chỉ có nền thì để trong suốt cho khỏi trông đục.
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const on = () => setStuck(scrollY > 4)
    on()
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])
  const { playing } = usePlayer()
  const nav = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<Pill>(last)
  const measure = () => {
    const a = nav.current?.querySelector<HTMLElement>('.navlink.active')
    last = a ? { x: a.offsetLeft, w: a.offsetWidth, on: true } : { ...last, on: false }
    setPill(last)
  }
  useLayoutEffect(() => {
    void nav.current?.offsetWidth // chốt style cũ trước khi đổi để transition chạy
    measure()
  }, [pathname])
  // Đổi cỡ màn (desktop ⇄ mobile) làm đổi kích thước nút nav, đo lại để viên thuốc không bị lệch.
  useLayoutEffect(() => {
    const ro = new ResizeObserver(measure)
    ro.observe(nav.current!)
    return () => ro.disconnect()
  }, [])
  const links = [
    { to: '/', end: true, icon: <HomeIcon />, label: t('navHome') },
    { to: '/tim-kiem', end: false, icon: <SearchIcon />, label: t('navSearch') },
    { to: '/cua-toi', end: false, icon: <UserIcon />, label: t('navMine') },
  ]
  const pagerOn = !!usePager()
  const back = useAppear(!!playing && !pathname.startsWith('/phim/'))
  const backTo = useRef('')
  if (playing) backTo.current = playing.to
  const other = lang === 'vi' ? 'en' : 'vi'
  return (
    <header className={`header${stuck ? ' stuck' : ''}`}>
      <div className="header-main">
      <Link to="/" className="logo" aria-label={t('appName')} title={t('appName')}>
        <svg aria-hidden="true" width="40" height="28" viewBox="5.5 13.5 53 37" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 30V24a8 8 0 0 1 16 0V30M24 24a8 8 0 0 1 16 0V30M40 24a8 8 0 0 1 16 0V30" stroke="#D8AE7E" />
          <path d="M8 34V40a8 8 0 0 0 16 0V34M24 40a8 8 0 0 0 16 0V34M40 40a8 8 0 0 0 16 0V34" stroke="#9A6236" />
        </svg>
        {!center && <span className="logo-text">{t('appName')}</span>}
      </Link>
      {center && <div className="header-center">{center}</div>}
      <div className={`header-right${pagerOn ? ' has-pager' : ''}${back.shown ? ' has-back' : ''}`}>
        <PagerBar />
        <div className="hr-row">
        <nav className="mainnav" aria-label={t('mainNav')} ref={nav}>
          <span className="navpill" aria-hidden="true" style={{ transform: `translateX(${pill.x}px)`, width: pill.w, opacity: pill.on ? 1 : 0 }} />
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} aria-label={l.label} title={l.label}
              className={({ isActive }) => `navlink${isActive ? ' active' : ''}`}>
              {l.icon}
            </NavLink>
          ))}
          {/* lối quay lại phim đang xem (đang có phim phát, như mini player) khi không ở trang xem */}
          {back.mounted && (
            <Link to={backTo.current} onClick={expand} className={`navlink back${back.shown ? ' in' : ''}`} aria-label={t('backToWatch')} title={t('backToWatch')} tabIndex={back.shown ? 0 : -1}><PlayIcon /></Link>
          )}
        </nav>
        <div className="lang">
          <button type="button" onClick={() => setLang(other)} aria-label={t('langAria')} title={t('langAria')}>{other.toUpperCase()}</button>
        </div>
        </div>
      </div>
      </div>
      {sub && <div className="header-sub">{sub}</div>}
    </header>
  )
}
