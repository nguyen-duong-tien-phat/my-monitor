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

/** Dãy số trang rút gọn: 1 2 3 … N / 1 … c … N / 1 … N-2 N-1 N */
function pageSeq(cur: number, total: number): (number | '…')[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1)
  if (cur <= 3) return [1, 2, 3, '…', total]
  if (cur >= total - 2) return [1, '…', total - 2, total - 1, total]
  return [1, '…', cur, '…', total]
}

function PagerBar() {
  const p = usePager()
  const { t } = useT()
  if (!p) return null
  const { page: cur, total } = p
  return (
    <nav className="pager-bar" aria-label={t('pageOf', { p: cur, n: total })}>
      <button type="button" className="pb-arrow" disabled={cur <= 1} onClick={() => p.go(cur - 1)} aria-label={t('prevPage')}><PrevIcon size={20} /></button>
      <div className="pb-nums">
        {pageSeq(cur, total).map((n, i) => n === '…'
          ? <span key={`e${i}`} className="pb-dots" aria-hidden="true">…</span>
          : <button key={n} type="button" className={`pb-num${n === cur ? ' cur' : ''}`} aria-current={n === cur ? 'page' : undefined} aria-label={t('pageN', { n })} onClick={() => p.go(n)}>{n}</button>)}
      </div>
      <span className="pb-size" title={t('pagerTitle', { n: p.count, total: p.all })}><b>{p.count}</b> / {p.all}</span>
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
  useLayoutEffect(() => {
    const a = nav.current?.querySelector<HTMLElement>('.navlink.active')
    last = a ? { x: a.offsetLeft, w: a.offsetWidth, on: true } : { ...last, on: false }
    void nav.current?.offsetWidth // chốt style cũ trước khi đổi để transition chạy
    setPill(last)
  }, [pathname])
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
