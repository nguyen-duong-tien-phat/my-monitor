import { useLayoutEffect, useRef, useState } from 'react'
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

const ChevronUp = () => <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 15 6-6 6 6" /></svg>

function PagerBar() {
  const p = usePager()
  const { t } = useT()
  if (!p) return null
  const { page: cur, total } = p
  return (
    <nav className="pager-bar" aria-label={t('pageOf', { p: cur, n: total })}>
      <button type="button" className="pb-arrow" disabled={cur <= 1} onClick={() => p.go(cur - 1)} aria-label={t('prevPage')}><PrevIcon size={20} /></button>
      <div className="pb-mid"><div className="pb-nums">
        {pageSeq(cur, total).map((n, i) => n === '…'
          ? <span key={`e${i}`} className="pb-dots" aria-hidden="true">…</span>
          : <button key={n} type="button" className={`pb-num${n === cur ? ' cur' : ''}`} aria-current={n === cur ? 'page' : undefined} aria-label={t('pageN', { n })} onClick={() => p.go(n)}>{n}</button>)}
      </div>
      <details className="pb-size" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false }}>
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
  )
}

/** `center`: nội dung chèn giữa logo và nav (ô tìm kiếm của trang Tìm phim, chỉ hiện ở desktop). */
export default function Header({ center }: { center?: ReactNode }) {
  const { t, lang, setLang } = useT()
  const { pathname } = useLocation()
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
  const other = lang === 'vi' ? 'en' : 'vi'
  return (
    <header className="header">
      <Link to="/" className="logo" aria-label={t('appName')} title={t('appName')}>
        <svg aria-hidden="true" width="40" height="28" viewBox="5.5 13.5 53 37" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 30V24a8 8 0 0 1 16 0V30M24 24a8 8 0 0 1 16 0V30M40 24a8 8 0 0 1 16 0V30" stroke="#D8AE7E" />
          <path d="M8 34V40a8 8 0 0 0 16 0V34M24 40a8 8 0 0 0 16 0V34M40 40a8 8 0 0 0 16 0V34" stroke="#9A6236" />
        </svg>
      </Link>
      {center && <div className="header-center">{center}</div>}
      <div className="header-right">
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
          {playing && !pathname.startsWith('/phim/') && (
            <Link to={playing.to} onClick={expand} className="navlink back" aria-label={t('backToWatch')} title={t('backToWatch')}><PlayIcon /></Link>
          )}
        </nav>
        <div className="lang">
          <button type="button" onClick={() => setLang(other)} aria-label={t('langAria')} title={t('langAria')}>{other.toUpperCase()}</button>
        </div>
        </div>
      </div>
    </header>
  )
}
