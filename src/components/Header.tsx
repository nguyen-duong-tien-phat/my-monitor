import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useT } from '../i18n'
import { HomeIcon, NextIcon, PrevIcon, SearchIcon, UserIcon } from './Icons'
import { usePager } from '../store/pager'
import type { ReactNode } from 'react'

interface Pill { x: number; w: number; on: boolean; snap?: boolean }
/** Mỗi trang tự render một Header mới, nên nhớ vị trí viên thuốc ở đây để nó trượt từ chỗ cũ sang chỗ mới. */
let last: Pill = { x: 0, w: 0, on: false }
/** Header mount lại ở mỗi trang nên nhớ ở đây viên thuốc đang đứng ở mục nào (`lastAt`) và mục nào đang mở nhãn (`lastExp`); -1 là chưa có / đang thu. */
let lastAt = -1, lastExp = -1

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
  // Đổi trang: chỉ các số còn lại trượt (FLIP) sang vị trí mới, số mới trượt vào theo hướng đi; số nào đứng yên thì đứng yên.
  const numsRef = useRef<HTMLDivElement>(null)
  const rects = useRef(new Map<string, number>())
  const lastCur = useRef(cur)
  useLayoutEffect(() => {
    const el = numsRef.current
    if (!el) { rects.current = new Map(); return }
    // Chỉ chạy khi đổi trang; render lại vì lý do khác (tải xong, đổi số đếm) chỉ cập nhật vị trí, không animation
    const changed = lastCur.current !== cur
    lastCur.current = cur
    const animate = changed && !matchMedia('(prefers-reduced-motion: reduce)').matches && rects.current.size > 0
    const next = new Map<string, number>()
    for (const c of Array.from(el.children) as HTMLElement[]) {
      const k = c.dataset.k!, x = c.getBoundingClientRect().left, old = rects.current.get(k)
      next.set(k, x)
      if (!animate) continue
      const opts = { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }
      if (old === undefined) c.animate([{ opacity: 0, transform: `translateX(${dir * 16}px)` }, { opacity: 1, transform: 'none' }], opts)
      else if (Math.abs(old - x) > 0.5) c.animate([{ transform: `translateX(${old - x}px)` }, { transform: 'none' }], opts)
    }
    rects.current = next
  })
  // Menu cỡ trang: render qua portal ra body để kính thấy được trang phía sau (thanh phân trang là backdrop root nên menu con trong đó không blur được).
  const [menu, setMenu] = useState(false)
  const menuAppear = useAppear(menu, 260)
  const [anchor, setAnchor] = useState({ left: 0, bottom: 0, ox: 0 })
  const MENU_W = 188
  const openMenu = (btn: HTMLElement) => {
    const r = btn.getBoundingClientRect()
    const left = Math.min(Math.max(8, r.right - MENU_W), innerWidth - MENU_W - 8)
    setAnchor({ left, bottom: innerHeight - r.top + 12, ox: r.left + r.width / 2 - left })
    setMenu(true)
  }
  // Đóng khi bấm ra ngoài / Esc / cuộn trang (không dùng onBlur: Safari không focus nút khi bấm).
  useEffect(() => {
    if (!menu) return
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest('.pb-menu, .pb-sizebtn')) setMenu(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    const close = () => setMenu(false)
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    addEventListener('resize', close)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); removeEventListener('resize', close) }
  }, [menu])
  useEffect(() => { if (!live) setMenu(false) }, [live])
  if (!p || !mounted) return null
  const { total } = p
  return (
    <div className={`pager-wrap${shown ? ' open' : ''}${settled ? ' settled' : ''}`}>
    <nav className="pager-bar" aria-label={t('pageOf', { p: cur, n: total })}>
      <button type="button" className="pb-arrow" disabled={cur <= 1} onClick={() => p.go(cur - 1)} aria-label={t('prevPage')}><PrevIcon size={20} /></button>
      <div className="pb-mid"><div className="pb-nums" ref={numsRef}>
        {pageSeq(cur, total).map((n, i) => n === '…'
          ? <span key={`e${i}`} data-k={`e${i}`} className="pb-dots" aria-hidden="true">…</span>
          : <button key={n} data-k={`n${n}`} type="button" className={`pb-num${n === cur ? ' cur' : ''}`} aria-current={n === cur ? 'page' : undefined} aria-label={t('pageN', { n })} onClick={() => p.go(n)}>{n}</button>)}
      </div>
      <div className="pb-size">
        <button type="button" className="pb-sizebtn" aria-expanded={menu} aria-haspopup="listbox" aria-label={t('pageSizeLabel')} title={t('pagerTitle', { n: p.count, total: p.all })}
          onClick={(e) => (menu ? setMenu(false) : openMenu(e.currentTarget))}><span><b>{p.count}</b> / {p.all}</span><ChevronUp /></button>
        {menuAppear.mounted && createPortal(
          <div className={`pb-menu${menu ? '' : ' out'}`} role="listbox" aria-label={t('pageSizeLabel')}
            style={{ left: anchor.left, bottom: anchor.bottom, width: MENU_W, transformOrigin: `${anchor.ox}px 100%` }}>
            <form className="pb-jump" onSubmit={(e) => {
              e.preventDefault()
              const v = +(new FormData(e.currentTarget).get('page') ?? 0)
              if (v >= 1) { setMenu(false); p.go(Math.min(v, total)) }
            }}>
              <div className="pb-menu-h">{t('jumpTo')}</div>
              <div className="pb-jump-row">
                <input name="page" inputMode="numeric" pattern="[0-9]*" maxLength={String(total).length} placeholder={`1–${total}`} aria-label={t('jumpTo')} autoComplete="off"
                  onChange={(e) => { e.target.value = e.target.value.replace(/\D/g, '') }} />
                <button type="submit" aria-label={t('jumpGo')}><NextIcon size={16} /></button>
              </div>
            </form>
            <div className="pb-menu-h">{t('pageSizeLabel')}</div>
            {p.sizes.map((o) => (
              <button key={o.n} type="button" role="option" aria-selected={o.n === p.size} className={o.n === p.size ? 'on' : ''}
                onClick={() => { setMenu(false); if (o.n !== p.size) p.setSize(o.n) }}>
                {o.n}<span>{t('nPages', { n: o.pages })}</span>
              </button>
            ))}
          </div>, document.body)}
      </div></div>
      <button type="button" className="pb-arrow" disabled={cur >= total} onClick={() => p.go(cur + 1)} aria-label={t('nextPage')}><NextIcon size={20} /></button>
    </nav>
    </div>
  )
}

/** `center`: nội dung chèn giữa logo và nav (ô tìm kiếm của trang Tìm phim, chỉ hiện ở desktop). `sub`: hàng cố định dưới thanh header (chip bộ lọc + số kết quả, chỉ desktop). */
export default function Header({ center, sub, logo = true }: { center?: ReactNode; sub?: ReactNode; logo?: boolean }) {
  const { t } = useT()
  const { pathname } = useLocation()
  // Kính chỉ hiện khi đã cuộn (có nội dung trôi dưới header); ở đầu trang chỉ có nền thì để trong suốt cho khỏi trông đục.
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const on = () => setStuck(scrollY > 4)
    on()
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])
  // kiểu transition vào của header theo trang (xem cuối styles.css)
  const kind = pathname === '/' ? 'home' : pathname.startsWith('/phim') ? 'watch' : pathname.startsWith('/tim-kiem') ? 'search' : 'me'
  const links = [
    { to: '/', end: true, icon: <HomeIcon />, label: t('navHome') },
    { to: '/tim-kiem', end: false, icon: <SearchIcon />, label: t('navSearch') },
    { to: '/cua-toi', end: false, icon: <UserIcon />, label: t('navMine') },
  ]
  const nav = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<Pill>(last)
  // Chuỗi chuyển mục: (1) nhãn mục cũ tắt, viên thuốc co về icon, (2) viên thuốc (cỡ icon) chạy sang mục mới, (3) nở ra thành nhãn.
  // Bề rộng nút đổi tức thì (CSS), chỉ viên thuốc và nhãn có transition nên không có layout nào bị animate (đỡ giật).
  const [at, setAt] = useState(lastAt)
  const [exp, setExp] = useState(lastExp)
  const idx = links.findIndex((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to)))
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    timers.current.forEach(clearTimeout); timers.current = []
    const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)) }
    const to = (a: number, e: number) => { lastAt = a; lastExp = e; setAt(a); setExp(e) }
    if (idx < 0) { lastAt = lastExp = -1; setAt(-1); setExp(-1); return } // trang xem phim: không mục nào sáng, viên thuốc tắt hẳn
    if (lastAt < 0) { to(idx, idx); return } // viên thuốc đang tắt: chỉ hiện ra ở mục mới, không chạy chuỗi di chuyển
    if (matchMedia('(max-width: 640px), (prefers-reduced-motion: reduce)').matches) { to(idx, idx); return }
    if (lastAt === idx && lastExp === idx) return
    lastExp = -1; setExp(-1)
    later(() => { lastAt = idx; setAt(idx); later(() => { lastExp = idx; setExp(idx) }, 520) }, lastAt === idx || lastAt < 0 ? 0 : 260)
    return () => timers.current.forEach(clearTimeout)
  }, [idx]) // eslint-disable-line react-hooks/exhaustive-deps
  const measure = () => {
    nav.current?.querySelectorAll<HTMLElement>('.navlink').forEach((l) => l.style.setProperty('--lw', `${Math.ceil(l.querySelector('span')!.getBoundingClientRect().width)}px`))
    const a = nav.current?.querySelector<HTMLElement>('.navlink.at')
    // Bề rộng nút đang animate nên đọc offsetWidth giữa chừng sẽ sai: lấy bề rộng đích (mở: 54px đệm/icon/khoảng cách + nhãn; thu: 38px) để viên thuốc co/nở cùng lúc với nút. Mục phía trước đã thu hẹp xong trước khi viên thuốc chạy (260ms > .25s), nên offsetLeft đúng.
    const wide = !matchMedia('(max-width: 640px)').matches
    const fin = a && wide ? (a.classList.contains('open') ? 54 + parseFloat(a.style.getPropertyValue('--lw')) : 38) : a?.offsetWidth
    last = a ? { x: a.offsetLeft, w: fin!, on: true, snap: !last.on } : { ...last, on: false, snap: false }
    setPill(last)
  }
  useLayoutEffect(() => {
    void nav.current?.offsetWidth // chốt style cũ trước khi đổi để transition chạy
    measure()
  }, [at, exp, idx])
  // Đổi cỡ màn (desktop ⇄ mobile) làm đổi kích thước nút nav, đo lại để viên thuốc không bị lệch.
  useLayoutEffect(() => {
    const ro = new ResizeObserver(measure)
    ro.observe(nav.current!)
    return () => ro.disconnect()
  }, [])
  const pg = usePager()
  const pagerOn = !!pg
  // Độ rộng thanh mobile theo số nút trang thật (2 mũi tên + các số + đệm); giữ lại giá trị cũ lúc thanh phân trang đang thu vào
  const slots = useRef(1)
  if (pg) slots.current = pageSeq(pg.page, pg.total).length
  const pw = slots.current * 32 + 2 * 30 + 24
  return (
    <header className={`header${stuck ? ' stuck' : ''}`} data-kind={kind}>
      <div className="header-main">
      {logo && <Link to="/" className="logo" aria-label={t('appName')} title={t('appName')}>
        <svg aria-hidden="true" width="40" height="28" viewBox="5.5 13.5 53 37" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength="1" strokeDasharray="1 1" d="M8 30V24a8 8 0 0 1 16 0V30M24 24a8 8 0 0 1 16 0V30M40 24a8 8 0 0 1 16 0V30" stroke="#D8AE7E" />
          <path pathLength="1" strokeDasharray="1 1" d="M8 34V40a8 8 0 0 0 16 0V34M24 40a8 8 0 0 0 16 0V34M40 40a8 8 0 0 0 16 0V34" stroke="#9A6236" />
        </svg>
        {!center && <span className="logo-text">{t('appName')}</span>}
      </Link>}
      {center && <div className="header-center">{center}</div>}
      <div className={`header-right${pagerOn ? ' has-pager' : ''}`} style={{ ['--pw' as string]: `${pw}px` }}>
        <PagerBar />
        <div className="hr-row">
        <nav className="mainnav" aria-label={t('mainNav')} ref={nav}>
          <span className={`navpill${exp >= 0 && exp === at ? ' grow' : ''}`} aria-hidden="true" style={{ transform: `translateX(${pill.x}px)`, width: pill.w, opacity: pill.on ? 1 : 0, ...(pill.snap && { transition: 'opacity .35s' }) }} />
          {links.map((l, k) => (
            <NavLink key={l.to} to={l.to} end={l.end} aria-label={l.label} title={l.label}
              className={`navlink${idx >= 0 && at === k ? ' at' : ''}${exp === k ? ' open' : ''}`}>
              {l.icon}<span>{l.label}</span>
            </NavLink>
          ))}
        </nav>
        </div>
      </div>
      </div>
      {sub && <div className="header-sub">{sub}</div>}
    </header>
  )
}
