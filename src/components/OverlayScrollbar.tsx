import { useEffect, useRef } from 'react'

const INSET = 4 // cách mép trên/dưới của vùng cuộn
const EDGE = 9 // 6px thanh + 3px cách mép phải
const MIN = 28
const HIDE_MS = 900

/**
 * Thanh cuộn nổi, thay cho thanh cuộn gốc (đã ẩn trong CSS nên không chiếm chỗ).
 * Một thanh `fixed` duy nhất, đặt theo phần tử vừa cuộn (hoặc cả trang),
 * chỉ hiện khi đang cuộn / rê chuột vào / kéo.
 */
export default function OverlayScrollbar() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const th = ref.current!
    let el: Element | null = null
    let timer = 0
    let hover = false
    let drag: { y: number; top: number; free: number; range: number } | null = null

    const hide = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (hover || drag) return
        th.style.opacity = '0'
        th.style.pointerEvents = 'none'
      }, HIDE_MS)
    }

    /** Đặt lại vị trí/kích thước; trả về false nếu phần tử không cuộn được. */
    const place = () => {
      if (!el) return false
      const doc = el === document.scrollingElement
      const r = doc
        ? { top: 0, right: document.documentElement.clientWidth, height: innerHeight }
        : el.getBoundingClientRect()
      const range = el.scrollHeight - el.clientHeight
      if (range <= 1) return false
      const track = r.height - INSET * 2
      const h = Math.max(MIN, (track * el.clientHeight) / el.scrollHeight)
      const free = track - h
      th.style.height = `${h}px`
      th.style.transform = `translate(${r.right - EDGE}px, ${r.top + INSET + (el.scrollTop / range) * free}px)`
      return { free, range }
    }

    const onScroll = (e: Event) => {
      const t = e.target === document ? document.scrollingElement : e.target
      if (!(t instanceof Element) || t === th) return
      el = t
      if (!place()) return
      th.style.opacity = '1'
      th.style.pointerEvents = 'auto'
      hide()
    }

    const onDown = (e: PointerEvent) => {
      const m = place()
      if (!el || !m) return
      drag = { y: e.clientY, top: el.scrollTop, ...m }
      th.setPointerCapture(e.pointerId)
      e.preventDefault()
    }
    const onMove = (e: PointerEvent) => {
      if (drag && el) el.scrollTop = drag.top + ((e.clientY - drag.y) / drag.free) * drag.range
    }
    const onUp = () => { drag = null; hide() }
    const onEnter = () => { hover = true; clearTimeout(timer) }
    const onLeave = () => { hover = false; hide() }

    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    th.addEventListener('pointerdown', onDown)
    th.addEventListener('pointermove', onMove)
    th.addEventListener('pointerup', onUp)
    th.addEventListener('pointercancel', onUp)
    th.addEventListener('pointerenter', onEnter)
    th.addEventListener('pointerleave', onLeave)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('scroll', onScroll, { capture: true })
      th.removeEventListener('pointerdown', onDown)
      th.removeEventListener('pointermove', onMove)
      th.removeEventListener('pointerup', onUp)
      th.removeEventListener('pointercancel', onUp)
      th.removeEventListener('pointerenter', onEnter)
      th.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <div ref={ref} className="scrollthumb" aria-hidden="true" />
}
