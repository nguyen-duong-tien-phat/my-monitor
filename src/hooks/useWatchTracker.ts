import { useEffect, useRef } from 'react'
import { getState, upsertHistory, type Entry } from '../store/library'

export interface Args {
  entry: Entry
  ep: { slug: string; name: string }
  epTotal: number | null
  durationSec: number
  isLast: boolean
  /** Gọi khi ước lượng giờ xem chạm hết thời lượng tập. Không có = không còn tập kế, dừng. */
  onEnd?: () => void
}

/**
 * Player là iframe khác origin nên không đọc được vị trí video thật.
 * Ở đây đếm số giây trang đang hiển thị (tab visible) cho tập hiện tại,
 * và ghi vào localStorage khi mở / mỗi 10s / ẩn tab / rời trang / đổi tập.
 * shortcut: đây chỉ là ước lượng (tua, tạm dừng làm lệch), nâng cấp khi lấy được m3u8.
 */
export function useWatchTracker(args: Args | null) {
  const latest = useRef(args)
  latest.current = args
  const flushRef = useRef(() => {})
  const slug = args?.entry.slug
  const epSlug = args?.ep.slug

  useEffect(() => {
    if (!slug || !epSlug) return
    // chốt args của đúng tập này: cleanup khi đổi tập không được ghi nhầm sang tập mới
    const a = latest.current!
    const prev = getState().history.find((h) => h.slug === slug && h.ep === epSlug)
    let secs = prev?.watchedSec ?? 0

    const flush = () => {
      upsertHistory({
        ...a.entry,
        ep: a.ep.slug,
        epName: a.ep.name,
        epTotal: a.epTotal,
        watchedSec: Math.floor(secs),
        durationSec: a.durationSec,
        done: a.isLast && a.durationSec > 0 && secs >= a.durationSec * 0.9,
      })
    }

    flushRef.current = flush
    flush()
    let ticks = 0
    // chỉ tự chuyển khi vượt mốc hết phim trong lần xem này (mở lại tập đã xem xong thì không bật ngược)
    let ended = a.durationSec <= 0 || secs >= a.durationSec
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      secs += 1
      if (!ended && secs >= a.durationSec) { ended = true; flush(); a.onEnd?.() }
      if (++ticks % 10 === 0) flush()
    }, 1000)
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [slug, epSlug])

  return () => flushRef.current()
}
