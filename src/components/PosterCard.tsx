import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { titles, useT } from '../i18n'
import { CloseIcon } from './Icons'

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
  onRemove?: () => void
  removeLabel?: string
}

export default function PosterCard({ to, thumb, name, origin, sub, detail, showAltTitle, onRemove, removeLabel }: Props) {
  const { lang } = useT()
  const title = titles({ name, origin }, lang)
  return (
    <div className="card">
      <Link to={to}>
        <div className="frame"><img src={thumb} alt={title.main} loading="lazy" /></div>
        <b>{title.main}</b>
        {showAltTitle && title.sub && <small>{title.sub}</small>}
        {sub && <small>{sub}</small>}
        {detail && <small>{detail}</small>}
      </Link>
      {onRemove && (
        <button type="button" className="icon-btn x" onClick={onRemove} aria-label={removeLabel}>
          <CloseIcon size={14} />
        </button>
      )}
    </div>
  )
}
