import type { ReactNode } from 'react'

const base = { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const
const mk = (d: ReactNode) => (p: { size?: number; fill?: string }) => (
  <svg {...base} width={p.size ?? 17} height={p.size ?? 17} fill={p.fill ?? 'none'}>{d}</svg>
)

export const HomeIcon = mk(<path d="M4 11l8-7 8 7v9H4z" />)
export const SearchIcon = mk(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>)
export const UserIcon = mk(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>)
export const PlayIcon = mk(<path d="M7 4v16l13-8z" fill="currentColor" stroke="none" />)
export const FilterIcon = mk(<path d="M4 5h16l-6 8v6l-4-2v-4z" />)
export const BookmarkIcon = mk(<path d="M6 4h12v17l-6-4-6 4z" />)
export const CloseIcon = mk(<path d="M6 6l12 12M18 6L6 18" />)
export const PrevIcon = mk(<path d="M15 6l-6 6 6 6" />)
export const NextIcon = mk(<path d="M9 6l6 6-6 6" />)
export const TagIcon = mk(<><path d="M4 4h8l8 8-8 8-8-8z" /><circle cx="8.5" cy="8.5" r="1.2" /></>)
export const GlobeIcon = mk(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>)
export const TrashIcon = mk(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />)
export const ExpandIcon = mk(<path d="M14 4h6v6M20 4l-8 8M10 20H4v-6M4 20l8-8" />)
export const CinemaIcon = mk(<><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></>)
export const ShrinkIcon = mk(<path d="M4 14h6v6M10 14l-7 7M20 10h-6V4M14 10l7-7" />)
export const ListIcon = mk(<path d="M5 6h14M5 12h14M5 18h9" />)
export const FilmIcon = mk(<><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M3 11h18M8 7l-2-4M14 7l-2-4M20 7l-2-4" /></>)

export const SettingsIcon = mk(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>)
export const PlusIcon = mk(<path d="M12 5v14M5 12h14" />)
