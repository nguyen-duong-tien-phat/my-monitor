import { Navigate, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Search from './pages/Search'
import Watch from './pages/Watch'
import Profile from './pages/Profile'
import OverlayScrollbar from './components/OverlayScrollbar'
import PlayerHost from './components/PlayerHost'
import Warp from './components/Warp'

export default function App() {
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
