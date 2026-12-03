import { Link, NavLink } from 'react-router-dom'
import { useT } from '../i18n'
import { HomeIcon, SearchIcon, UserIcon } from './Icons'

export default function Header() {
  const { t, lang, setLang } = useT()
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
        <nav className="mainnav" aria-label={t('mainNav')}>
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
