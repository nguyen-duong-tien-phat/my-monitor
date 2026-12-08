import { useEffect, useRef } from 'react'
import { useWarpActive } from '../store/warp'

const OUT_MS = 280, IN_MS = 380

/**
 * Bộ lọc SVG dùng chung (`filter: url(#wp)`) cho mọi chỗ nhoè loang: nhiễu trôi liên tục, độ méo lên khi có chỗ giữ (holdWarp)
 * trong OUT_MS và xuống trong IN_MS, tuyến tính rồi làm mượt hai đầu để không có đuôi chậm. Rảnh thì dừng vòng lặp.
 */
export default function Warp() {
  const on = useWarpActive()
  const onRef = useRef(on)
  onRef.current = on
  const amp = useRef(0)
  const raf = useRef(0)
  const D = useRef<SVGFEDisplacementMapElement>(null)
  // Chỉ chạy rAF khi độ méo còn đang lên/xuống; đứng yên ở mức tối đa thì không vẽ lại gì (nhiễu cố định, chuyển động trôi do CSS .warp lo, rẻ hơn nhiều).
  useEffect(() => {
    if (raf.current) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = now - last; last = now
      const target = onRef.current ? 1 : 0
      amp.current += Math.sign(target - amp.current) * Math.min(Math.abs(target - amp.current), dt / (onRef.current ? OUT_MS : IN_MS))
      const e = amp.current * amp.current * (3 - 2 * amp.current)
      D.current?.setAttribute('scale', (e * 150).toFixed(1))
      raf.current = amp.current !== target ? requestAnimationFrame(tick) : 0
    }
    raf.current = requestAnimationFrame(tick)
  }, [on])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <filter id="wp" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.009 0.012" numOctaves="2" seed="3" result="n" />
          <feDisplacementMap ref={D} in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  )
}
