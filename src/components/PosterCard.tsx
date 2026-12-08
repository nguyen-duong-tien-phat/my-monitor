import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { titles, useT } from '../i18n'
import { toggleSaved, useLibrary, type Entry } from '../store/library'
import { BookmarkIcon, CloseIcon } from './Icons'
import HoverInfo from './HoverInfo'
import { launchFlight } from './flight'

interface Props {
  to: string
  thumb: string
  name: string
  origin?: string
  /** Dòng phụ dạng chữ (vd loại phim) */
  sub?: string
  /** Hiện tên còn lại (VI↔gốc) và dòng meta dưới tiêu đề, dùng ở kết quả tìm kiếm */
  detail?: ReactNode
  showAltTitle?: boolean
  /** Có thì hiện nút lưu (để coi sau) trên thẻ */
  save?: Entry
  /** Có thì thẻ trượt lên mờ dần khi xuất hiện, trễ theo thứ tự (tối đa vài thẻ đầu) */
  index?: number
  /** Đang bị gỡ khỏi danh sách: thu nhỏ mờ dần trước khi bị bỏ hẳn */
  leaving?: boolean
  onRemove?: () => void
  removeLabel?: string
}

export default function PosterCard({ to, thumb, name, origin, sub, detail, showAltTitle, save, index, leaving, onRemove, removeLabel }: Props) {
  const { t } = useT()
  const isSaved = useLibrary().saved.some((x) => x.slug === save?.slug)
  const title = titles({ name, origin })
  // Popover thông tin khi rê chuột (chỉ desktop có chuột): hiện sau một nhịp để lướt qua không nháy, đi theo con trỏ.
  const slug = /^\/phim\/([^/?#]+)/.exec(to)?.[1]
  const cur = useRef({ x: 0, y: 0 })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const canHover = () => !!slug && innerWidth > 640 && matchMedia('(hover: hover) and (pointer: fine)').matches
  return (
    <div className={`card${index === undefined ? '' : ' enter'}${leaving ? ' leaving' : ''}`} style={index === undefined ? undefined : { '--i': Math.min(index, 12) } as React.CSSProperties}
      onMouseEnter={(e) => { cur.current = { x: e.clientX, y: e.clientY }; if (canHover()) timer.current = setTimeout(() => setPos(cur.current), 350) }}
      onMouseMove={(e) => { cur.current = { x: e.clientX, y: e.clientY }; if (pos) setPos(cur.current) }}
      onMouseLeave={() => { clearTimeout(timer.current); setPos(null) }}>
      {pos && slug && <HoverInfo slug={slug} name={name} origin={origin} x={pos.x} y={pos.y} />}
      <Link to={to} onClick={slug ? (e) => launchFlight(e.currentTarget.querySelector('img')) : undefined}>
        <div className="frame"><span className="warp"><img src={thumb} alt={title.main} loading="lazy" /></span></div>
        <b>{title.main}</b>
        {showAltTitle && title.sub && <small>{title.sub}</small>}
        {sub && <small>{sub}</small>}
        {detail && <small>{detail}</small>}
      </Link>
      {save && (
        <button type="button" className={`save-btn ${isSaved ? 'on' : ''}`} aria-pressed={isSaved} aria-label={isSaved ? t('watchLaterSaved') : t('watchLater')} title={isSaved ? t('watchLaterSaved') : t('watchLater')} onClick={() => toggleSaved(save)}>
          <BookmarkIcon size={15} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      )}
      {onRemove && (
        <button type="button" className="icon-btn x" onClick={onRemove} aria-label={removeLabel}>
          <CloseIcon size={14} />
        </button>
      )}
    </div>
  )
}
