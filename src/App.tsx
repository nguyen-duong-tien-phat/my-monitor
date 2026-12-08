import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Search from './pages/Search'
import Watch from './pages/Watch'
import Profile from './pages/Profile'
import OverlayScrollbar from './components/OverlayScrollbar'
import PlayerHost from './components/PlayerHost'
import Warp from './components/Warp'

const order = (p: string) => (p === '/' ? 0 : p.startsWith('/tim-kiem') ? 1 : p.startsWith('/cua-toi') ? 2 : 3)

/** Chuyển trang: nội dung trang mới (trừ header) trượt vào theo hướng của tab (tab sau → từ phải), nhoè → rõ; sang trang xem thì chỉ mờ → rõ (không dịch/phóng, để poster bay đo đúng ô video). Class tồn tại ~0,8s. */
function useRouteTransition() {
  const { pathname } = useLocation()
  const prev = useRef(pathname)
  useEffect(() => {
    if (prev.current === pathname) return
    const from = order(prev.current), to = order(pathname)
    prev.current = pathname
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = document.documentElement
    const small = innerWidth <= 640
    el.style.setProperty('--rx', to === 3 || from === 3 ? '0px' : `${(to > from ? 1 : -1) * (small ? 32 : 48)}px`)
    el.classList.add('route-in')
    const id = setTimeout(() => el.classList.remove('route-in'), 1300) // dài hơn animation lâu nhất của header (~1,2s)
    return () => clearTimeout(id)
  }, [pathname])
}

export default function App() {
  useRouteTransition()
  return (
    <>
      <OverlayScrollbar />
      <Warp />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tim-kiem" element={<Search />} />
        <Route path="/phim/:slug/:tap?" element={<Watch />} />
        <Route path="/cua-toi" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <PlayerHost />
    </>
  )
}
