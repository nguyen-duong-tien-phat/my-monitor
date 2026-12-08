/**
 * Mở trang xem từ một poster: bản sao poster nở từ vị trí thẻ sang ô video (đo từ khung chờ `.ws-player` của trang xem),
 * nằm đó đến khi video thật hiện ra (class `watch-reveal` trên <html>) thì mờ đi. Chỉ dùng transform-free left/top/width/height trên MỘT phần tử, trong ~0,6s.
 */
const MOVE = 600
export function launchFlight(img: HTMLImageElement | null | undefined) {
  if (!img || innerWidth <= 640 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = img.getBoundingClientRect()
  const el = document.createElement('img')
  el.src = img.currentSrc || img.src
  el.className = 'poster-flight'
  Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
  document.body.appendChild(el)
  const done = () => { el.style.transition = 'opacity .3s ease'; el.style.opacity = '0'; setTimeout(() => el.remove(), 350) }
  let tries = 0
  const find = () => {
    const t = document.querySelector('.ws-player, .watch-page .player')?.getBoundingClientRect()
    if (!t || !t.width) { if (++tries < 40) return void requestAnimationFrame(find); return done() }
    el.getBoundingClientRect()
    el.style.transition = ['left', 'top', 'width', 'height', 'border-radius'].map((p) => `${p} ${MOVE}ms cubic-bezier(.65,0,.25,1)`).join(',')
    Object.assign(el.style, { left: `${t.left}px`, top: `${t.top}px`, width: `${t.width}px`, height: `${t.height}px`, borderRadius: '16px' })
    // chờ video thật hiện (hết `watch-boot`, tối đa 5s) rồi mờ đi
    const t0 = performance.now()
    const wait = () => (!document.documentElement.classList.contains('watch-boot') || performance.now() - t0 > 5000 ? done() : void requestAnimationFrame(wait))
    setTimeout(wait, MOVE)
  }
  requestAnimationFrame(find)
}
