import { useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useT } from '../i18n'
import { HomeIcon, SearchIcon, UserIcon } from './Icons'

interface Pill { x: number; w: number; on: boolean }
/** Mỗi trang tự render một Header mới, nên nhớ vị trí viên thuốc ở đây để nó trượt từ chỗ cũ sang chỗ mới. */
let last: Pill = { x: 0, w: 0, on: false }

export default function Header() {
  const { t, lang, setLang } = useT()
  const { pathname } = useLocation()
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
      <Link to="/" className="logo">{t('appName')}</Link>
      <div className="header-right">
        <nav className="mainnav" aria-label={t('mainNav')} ref={nav}>
          <span className="navpill" aria-hidden="true" style={{ transform: `translateX(${pill.x}px)`, width: pill.w, opacity: pill.on ? 1 : 0 }} />
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} aria-label={l.label} title={l.label}
              className={({ isActive }) => `navlink${isActive ? ' active' : ''}`}>
              {l.icon}
            </NavLink>
          ))}
        </nav>
        <div className="lang">
          <button type="button" onClick={() => setLang(other)} aria-label={t('langAria')} title={t('langAria')}>{other.toUpperCase()}</button>
        </div>
      </div>
    </header>
  )
}
