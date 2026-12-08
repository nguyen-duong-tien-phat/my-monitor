import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import Header from '../components/Header'
import PosterCard from '../components/PosterCard'
import { QueryState } from '../components/State'
import { CloseIcon, FilmIcon, FilterIcon, GlobeIcon, ListIcon, NextIcon, PlusIcon, PrevIcon, SearchIcon, SettingsIcon, TagIcon } from '../components/Icons'
import { kindKey, useT, type T } from '../i18n'
import { LISTS, byCountry, byGenre, countries, genres, itemType, list, listPaged, search, type Item, type MovieType, type Page } from '../api/movies'
import { unwatched, useLibrary, type Entry, type Recent, type Saved } from '../store/library'
import { setPager } from '../store/pager'
import { holdWarp } from '../store/warp'
import { useLingerList } from '../hooks/useLingerList'
import { addShelf, removeShelf, updateShelf, useShelves, type ShelfCfg } from '../store/shelves'

type Base = NonNullable<Recent['base']>
type Tab = Base['kind']
interface Filters { q: string; base: Base | null; type: MovieType | null; year: string | null }
/** Lọc theo năm chỉ áp dụng được khi tìm từ khoá / theo thể loại / theo quốc gia (danh-sach/* bỏ qua `year`). */
const yearOk = (f: Filters) => !!(f.q.trim() || f.base?.kind === 'genre' || f.base?.kind === 'country')
const THIS_YEAR = new Date().getFullYear()

const fromParams = (sp: URLSearchParams): Filters => {
  const kind = sp.get('bk') as Tab | null, slug = sp.get('bs')
  const type = sp.get('t')
  return {
    q: sp.get('q') ?? '',
    base: kind && slug ? { kind, slug, label: sp.get('bl') ?? slug } : null,
    type: type === 'series' || type === 'single' ? type : null,
    year: /^\d{4}$/.test(sp.get('y') ?? '') ? sp.get('y') : null,
  }
}
const toParams = (f: Filters, page = 1) => {
  const p = new URLSearchParams()
  if (f.q.trim()) p.set('q', f.q.trim())
  if (f.base) { p.set('bk', f.base.kind); p.set('bs', f.base.slug); p.set('bl', f.base.label) }
  if (f.type) p.set('t', f.type)
  if (f.year && yearOk(f)) p.set('y', f.year)
  if (page > 1) p.set('p', String(page))
  return p
}
/** Nhãn hiển thị của bộ lọc nền; "danh sách" lưu slug nên dịch theo ngôn ngữ hiện tại. */
const baseLabel = (b: Base, t: T) => (b.kind === 'list' ? t(LISTS.find((l) => l.slug === b.slug)?.label ?? 'listUpdated') : b.label)

// Kiểu hiển thị của từng loại chip (màu, icon, class) — khớp mockup.
const KIND = {
  kw: { cls: 'kw', icon: <SearchIcon size={15} /> },
  genre: { cls: 'genre', icon: <TagIcon size={15} /> },
  country: { cls: 'country', icon: <GlobeIcon size={15} /> },
  list: { cls: 'list', icon: <ListIcon size={15} /> },
  year: { cls: 'year', icon: <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg> },
} as const

/** Phim trong kết quả/shelf → bản ghi lưu. API đôi khi trả {} cho poster_url, itemType có thể rỗng. */
const toEntry = (m: Item): Entry => ({
  slug: m.slug, name: m.name, origin: m.origin_name, thumb: m.thumb_url,
  backdrop: typeof m.poster_url === 'string' && m.poster_url ? m.poster_url : m.thumb_url,
  type: itemType(m) ?? 'single',
})

function Chip({ kind, label, onRemove, removeLabel }: { kind: keyof typeof KIND; label: string; onRemove?: () => void; removeLabel?: string }) {
  return (
    <span className={`chip ${KIND[kind].cls}`}>
      {KIND[kind].icon}<span>{label}</span>
      {onRemove && <button type="button" onClick={onRemove} aria-label={removeLabel}><CloseIcon size={12} /></button>}
    </span>
  )
}

function TypeChip({ type, t, onRemove, mini = true }: { type: MovieType; t: T; onRemove?: () => void; mini?: boolean }) {
  return (
    <span className={`chip type${mini ? ' mini' : ''}`}>
      <FilmIcon size={12} />{t(kindKey(type))}
      {onRemove && <button type="button" onClick={onRemove} aria-label={t('removeX', { x: t(kindKey(type)) })}><CloseIcon size={12} /></button>}
    </span>
  )
}

/** Hàng chip của bộ lọc: dùng cho cả bản nháp trong panel lẫn bộ lọc đã áp dụng. */
function ActiveChips({ f, set, t, showType = true, removable = true }: { f: Filters; set: (n: Partial<Filters>) => void; t: T; showType?: boolean; removable?: boolean }) {
  const kw = f.q.trim()
  const rm = (fn: () => void) => (removable ? fn : undefined)
  return (
    <>
      {kw && <Chip kind="kw" label={kw} onRemove={rm(() => set({ q: '' }))} removeLabel={t('removeKeyword')} />}
      {f.base && <Chip kind={f.base.kind} label={baseLabel(f.base, t)} onRemove={rm(() => set({ base: null }))} removeLabel={t('removeX', { x: baseLabel(f.base, t) })} />}
      {showType && f.type && <TypeChip type={f.type} t={t} mini={false} onRemove={rm(() => set({ type: null }))} />}
      {f.year && yearOk(f) && <Chip kind="year" label={f.year} onRemove={rm(() => set({ year: null }))} removeLabel={t('removeX', { x: f.year })} />}
    </>
  )
}

/** Hàng phim gợi ý ở trạng thái chưa tìm: lấy trang 1 của một danh sách có sẵn của API. */
/** Khung chờ cùng bố cục thẻ phim (poster 2:3 + hai dòng chữ), dùng khi đang tải kết quả / shelf. */
function Skeletons({ n, label }: { n: number; label: string }) {
  return Array.from({ length: n }, (_, i) => (
    <div key={i} className="card skel" role={i ? undefined : 'status'} aria-label={i ? undefined : label} aria-hidden={i ? true : undefined}>
      <div className="frame" /><i /><i />
    </div>
  ))
}

/** Hàng xuất hiện giữa chừng (vd vừa bấm lưu phim đầu tiên): mở dần chiều cao thay vì đẩy cả trang xuống một nhát. `skip`: có sẵn từ lúc vào trang thì không cần. */
function Reveal({ skip, leaving, children }: { skip: boolean; leaving?: boolean; children: ReactNode }) {
  const [anim] = useState(!skip)
  const [done, setDone] = useState(false)
  return <div className={leaving ? 'reveal out' : anim && !done ? 'reveal' : undefined} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setDone(true) }}>{children}</div>
}

/** Hàng "Lưu mà chưa coi": mỗi thẻ có nút lưu; bỏ lưu thì thẻ thu lại, hết sạch thì cả hàng khép lại. */
function SavedRow({ saved, skip, t }: { saved: Saved[]; skip: boolean; t: T }) {
  const list = useLingerList(saved.slice(0, ROW_MAX), 400, (m) => m.slug)
  if (!list.length) return null
  return (
    <Reveal skip={skip} leaving={saved.length === 0}>
      <section>
        <div className="section-head" style={{ marginBottom: 20 }}>
          <div className="section-title"><h2 className="h2">{t('savedTitle')}</h2><span className="count">{t(saved.length === 1 ? 'nMovies1' : 'nMovies', { n: saved.length })}</span></div>
          {saved.length > ROW_MAX && <Link to="/cua-toi" className="btn small">{t('seeAll')}</Link>}
        </div>
        <Rail n={list.length}>
          {list.map(({ item: m, leaving }, i) => (
            <PosterCard key={m.slug} index={i} leaving={leaving} to={`/phim/${m.slug}`} thumb={m.thumb} name={m.name} origin={m.origin} sub={t(kindKey(m.type))} save={m} />
          ))}
        </Rail>
      </section>
    </Reveal>
  )
}

/** Đổi giữa trang chủ tìm kiếm và kết quả: bản cũ nằm lại thêm chút, mờ dần phía trên trong lúc bản mới hiện ra. */
function Swap({ k, children }: { k: string; children: ReactNode }) {
  const prev = useRef({ k, children })
  const [ghost, setGhost] = useState<ReactNode>(null)
  useLayoutEffect(() => {
    if (prev.current.k !== k) setGhost(prev.current.children)
    prev.current = { k, children }
  }, [k, children])
  useEffect(() => {
    if (!ghost) return
    const id = setTimeout(() => setGhost(null), 320)
    return () => clearTimeout(id)
  }, [ghost])
  return <div className="swap">{ghost && <div className="leave" aria-hidden="true" inert>{ghost}</div>}<div key={k} className={ghost ? 'arrive' : undefined}>{children}</div></div>
}

// Nhịp một lần tải: nhoè loang ra (OUT) → đợi tối thiểu HOLD → đổi sang phim mới khi còn nhoè (chồng mờ XF) → rõ lại (IN).
// Chạy đủ ba pha kể cả khi mạng nhanh, chỉ ngắn. Chưa có gì để nhoè (hàng mới, lần đầu) thì hiện skeleton tối thiểu SKEL.
const OUT_MS = 280, HOLD_MS = 80, IN_MS = 380, XF_MS = 220, SKEL_MS = 900
type Phase = 'skel' | 'out' | 'wait' | 'in' | 'show'
interface StagedState<T> { shown: T | undefined; prev: T | undefined; phase: Phase; via: 'xf' | 'skel' }

/** Tải sẵn và giải mã ảnh (tối đa 4s) để lúc rõ lại không bị giật vì ảnh chưa kịp hiện. */
const preload = (urls: string[]) => Promise.race([
  Promise.all(urls.map((u) => { const im = new Image(); im.src = u; return im.decode().catch(() => {}) })),
  new Promise((ok) => setTimeout(ok, 4000)),
])

/**
 * Trình tự tải của một vùng phim. `key` đổi = một lần tải mới (rỗng = chưa có gì để hiện); `fresh` là dữ liệu của đúng key đó, undefined khi chưa có;
 * `imgs` liệt kê ảnh cần tải sẵn trước khi rõ lại.
 */
function useStaged<T>(key: string, fresh: T | undefined, imgs: (d: T) => string[]): StagedState<T> {
  const [shown, setShown] = useState<T>()
  const [prev, setPrev] = useState<T>()
  const [phase, setPhase] = useState<Phase>('skel')
  const [via, setVia] = useState<'xf' | 'skel'>('skel')
  const [gate, setGate] = useState(false)
  const cur = useRef({ shown, phase })
  cur.current = { shown, phase }
  const freshRef = useRef(fresh)
  freshRef.current = fresh
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const run = useRef(0) // đổi mỗi lần key đổi: kết quả preload của lần cũ bị bỏ
  const swapped = useRef(-1)
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    timers.current.forEach(clearTimeout); timers.current = []
    run.current++
    setGate(false); setPrev(undefined)
    if (key && cur.current.shown !== undefined && cur.current.phase !== 'skel') {
      setPhase('out')
      later(() => setPhase('wait'), OUT_MS)
      later(() => setGate(true), OUT_MS + HOLD_MS)
    } else {
      if (!key) setShown(undefined)
      setPhase('skel')
      later(() => setGate(true), SKEL_MS)
    }
  }, [key])
  const ready = fresh !== undefined
  useEffect(() => {
    if (!key || !gate || !ready || (phase !== 'skel' && phase !== 'wait') || swapped.current === run.current) return
    swapped.current = run.current
    const id = run.current, from = phase === 'wait' ? cur.current.shown : undefined
    preload(imgs(freshRef.current as T)).then(() => {
      if (run.current !== id) return
      setPrev(from); setVia(from === undefined ? 'skel' : 'xf')
      setShown(freshRef.current); setPhase('in')
      later(() => setPrev(undefined), XF_MS)
      later(() => setPhase('show'), IN_MS)
    })
  }, [key, gate, ready, phase]) // eslint-disable-line react-hooks/exhaustive-deps
  // Bộ lọc SVG chỉ cần chạy khi đang nhoè / rõ lại
  useEffect(() => (phase === 'out' || phase === 'wait' || phase === 'in' ? holdWarp() : undefined), [phase])
  return { shown, prev, phase, via }
}

/** Khung hiển thị theo trình tự của useStaged: bản cũ nhoè loang nằm lại để chồng mờ sang bản mới; skeleton chỉ có khi chưa có gì để nhoè. */
function Staged<T>({ st, skeleton, render }: { st: StagedState<T>; skeleton: ReactNode; render: (d: T) => ReactNode }) {
  const { shown, prev, phase, via } = st
  const skel = phase === 'skel' || (phase === 'in' && via === 'skel')
  return (
    <div className={`stage ${phase}`}>
      {prev !== undefined && <div key="o" className="stage-old" aria-hidden="true" inert>{render(prev)}</div>}
      {shown !== undefined && phase !== 'skel' && <div key="m" className={`stage-main${via === 'xf' ? ' xf' : ''}`} /* theo `via` chứ không theo `prev`: bản cũ gỡ đi giữa chừng mà đổi class thì animation mainin chạy lại, gây chớp */>{render(shown)}</div>}
      {skel && <div key="s" className="stage-skel">{skeleton}</div>}
    </div>
  )
}

/** Số phim tối đa mỗi hàng ở trang chủ tìm kiếm; hàng luôn một dòng, thừa chiều ngang thì cuộn. */
const ROW_MAX = 10

/** Hàng cuộn ngang, không thanh cuộn: mũi tên hiện ở mép còn nội dung để cuộn tới (vuốt/trackpad vẫn dùng được). */
function Rail({ n, children }: { n: number; children: ReactNode }) {
  const { t } = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ l: false, r: false })
  const update = () => {
    const el = ref.current
    if (el) setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }
  useEffect(() => {
    update()
    const ro = new ResizeObserver(update)
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [n])
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className={`rail${edge.l ? ' fade-l' : ''}${edge.r ? ' fade-r' : ''}`}>
      <div className="grid sec" ref={ref} onScroll={update}>{children}</div>
      {edge.l && <button type="button" className="rail-btn l" aria-label={t('scrollPrev')} onClick={() => go(-1)}><PrevIcon size={16} /></button>}
      {edge.r && <button type="button" className="rail-btn r" aria-label={t('scrollNext')} onClick={() => go(1)}><NextIcon size={16} /></button>}
    </div>
  )
}

/**
 * Thân panel Bộ lọc dùng chung (thanh tìm kiếm và chỗ chỉnh hàng phim): tab nguồn → chip mục → loại phim (+ `extra`, vd năm) → chân panel (`foot`).
 * `tab` là tab đang xem, không nhất thiết là mục đang chọn; `enabled` bật tải danh sách thể loại / quốc gia.
 */
function FilterBody({ tab, onTab, enabled, isOn, onPick, type, onType, extra, foot, t }: {
  tab: Tab; onTab: (t: Tab) => void; enabled: boolean
  isOn: (slug: string) => boolean; onPick: (slug: string, label: string, wasOn: boolean) => void
  type: MovieType | null; onType: (v: MovieType | null) => void
  extra?: ReactNode; foot: ReactNode; t: T
}) {
  const opts = useQuery({ queryKey: [tab], queryFn: tab === 'genre' ? genres : countries, enabled: enabled && tab !== 'list', staleTime: Infinity })
  const tabs: { id: Tab; label: string }[] = [
    { id: 'genre', label: t('tabGenre') },
    { id: 'country', label: t('tabCountry') },
    { id: 'list', label: t('tabList') },
  ]
  const options = tab === 'list' ? LISTS.map((l) => ({ slug: l.slug, label: t(l.label) })) : (opts.data ?? []).map((o) => ({ slug: o.slug, label: o.name }))
  return (
    <>
      <div>
        <div className="chips tabs">
          {tabs.map((x) => (
            <button key={x.id} type="button" className={`btn tabbtn ${x.id}${tab === x.id ? ' on' : ''}`} onClick={() => onTab(x.id)}>{x.label}</button>
          ))}
        </div>
        <div className="opts" role="group" aria-label={tabs.find((x) => x.id === tab)!.label}>
          {opts.isLoading && tab !== 'list' && <span className="muted">{t('loading')}</span>}
          {opts.isError && <button type="button" className="btn small" onClick={() => opts.refetch()}>{t('retry')}</button>}
          {options.map((o) => {
            const on = isOn(o.slug)
            return (
              <button key={o.slug} type="button" className={`opt ${tab}${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPick(o.slug, o.label, on)}>
                <span className="opt-l">{o.label}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="extra-sec">
        <div className="type-sec">
          <div className="step">{t('typeLabel')}</div>
          <TypeSwitch value={type} onChange={onType} label={t('typeLabel')}
            items={[{ v: null, label: t('all') }, ...(['series', 'single'] as const).map((k) => ({ v: k, label: t(kindKey(k)) }))]} />
        </div>
        {extra}
      </div>
      <div className="panel-foot">{foot}</div>
    </>
  )
}

/** Ô nhập năm (4 ô số) dùng chung cho panel bộ lọc ở thanh tìm kiếm và pop-up của hàng phim. `ok`: bộ lọc hiện tại có áp dụng được năm không. */
function YearSec({ year, ok, onChange, t }: { year: string | null; ok: boolean; onChange: (y: string | null) => void; t: T }) {
  const [yrText, setYrText] = useState(year ?? '')
  useEffect(() => { if (year) setYrText(year); else setYrText((v) => (v.length === 4 ? '' : v)) }, [year])
  return (
    <div className="year-sec">
      <label className="step" htmlFor="year-input">{t('yearLabel')}</label>
      <div className="yr-field">
        {/* 4 ô số: một input thật (gõ, dán, xoá) phủ lên 4 ô hiển thị. Đủ 4 số trong 1900 → năm nay mới lọc */}
        <div className={`yr-cells${ok ? '' : ' off'}`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={`yr-cell${yrText[i] ? ' f' : ''}${i === yrText.length ? ' cur' : ''}`}>{yrText[i] ?? ''}</span>)}
          <input id="year-input" className="yr-input" inputMode="numeric" autoComplete="off" maxLength={4} disabled={!ok} value={yrText} aria-label={t('yearLabel')}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '')
              setYrText(v)
              if (!v) onChange(null)
              else if (v.length === 4 && +v >= 1900 && +v <= THIS_YEAR) onChange(v)
              else if (year) onChange(null)
            }} />
        </div>
        {(yrText || year) && <button type="button" className="yr-clear" aria-label={t('removeX', { x: t('yearLabel') })} onClick={() => { setYrText(''); onChange(null) }}><CloseIcon size={12} /></button>}
      </div>
      <p className="muted year-hint">{t('yearHint')}</p>
    </div>
  )
}

/** Vòng đời pop-up bộ lọc: giữ mounted thêm chút để chạy animation đóng; bấm ra ngoài (trừ vùng `ignore`) hoặc Esc = Huỷ. */
function usePopup(open: boolean, cancel: () => void, ignore: string) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    if (open) return setMounted(true)
    const id = setTimeout(() => setMounted(false), 280)
    return () => clearTimeout(id)
  }, [open])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest(ignore)) cancel() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel() }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open, cancel, ignore])
  return mounted
}

/**
 * Nút + panel bộ lọc dính liền: `<FilterPop panel={(close) => …}>icon Bộ lọc</FilterPop>` hoặc `<FilterPop …>icon</FilterPop>`.
 * Panel (portal, kính, animation mở/đóng, bottom sheet trên mobile) mọc ra từ nút; khi mở, nút thành "tai" của panel: cùng kính, đáy nút thông xuống panel.
 * `align`: mép của panel thẳng hàng với mép phải (`end`) hoặc trái (`start`) của nút; `width`: số px hoặc `'button'` (panel rộng đúng bằng nút).
 */
function FilterPop({ children, panel, label, className = '', align = 'end', width = 720, onOpen, onOpenChange, btnRef }: {
  children: ReactNode; panel: (close: () => void) => ReactNode; label?: string; className?: string
  align?: 'start' | 'end'; width?: number | 'button'
  onOpen?: () => void; onOpenChange?: (open: boolean) => void; btnRef?: RefObject<HTMLButtonElement | null>
}) {
  const id = useId()
  const own = useRef<HTMLButtonElement>(null)
  const btn = btnRef ?? own
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const mounted = usePopup(open, close, `[data-pop="${id}"]`)
  useEffect(() => onOpenChange?.(open), [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pos, setPos] = useState<React.CSSProperties | undefined>()
  const [up, setUp] = useState(false)
  useLayoutEffect(() => {
    if (!open && !mounted) return
    const measure = () => {
      const el = btn.current
      if (!el || innerWidth <= 640) return setPos(undefined) // mobile: bottom sheet theo CSS
      const r = el.getBoundingClientRect(), w = width === 'button' ? r.width : Math.min(width, innerWidth - 32)
      const left = Math.max(16, align === 'end' ? r.right - w : r.left) // không kẹp phía kia: panel phải thẳng mép với nút để liền khối
      const below = innerHeight - r.bottom > 380 || r.top < innerHeight - r.bottom // đủ chỗ phía dưới thì mở xuống, không thì mở lên
      const ox = r.left + r.width / 2 - left, R = 20
      // góc dính vào nút để vuông: nút là "tai" ở góc `align` (hoặc cả cạnh khi panel rộng bằng nút)
      const sq = width === 'button' ? [0, 0] : align === 'end' ? [0, 1] : [1, 0] // [trái, phải] của cạnh dính: 1 = vuông
      const edge = [sq[0] ? 0 : R, sq[1] ? 0 : R]
      if (width === 'button') edge[0] = edge[1] = 0
      const rad = below ? `${edge[0]}px ${edge[1]}px ${R}px ${R}px` : `${R}px ${R}px ${edge[1]}px ${edge[0]}px`
      setUp(!below)
      setPos(below
        ? { left, width: w, top: r.bottom, maxHeight: `calc(100vh - ${r.bottom + 24}px)`, transformOrigin: `${ox}px 0`, borderRadius: rad }
        : { left, width: w, top: 'auto', bottom: innerHeight - r.top, maxHeight: `calc(100vh - ${innerHeight - r.top + 24}px)`, transformOrigin: `${ox}px 100%`, borderRadius: rad })
    }
    measure()
    addEventListener('resize', measure)
    addEventListener('scroll', measure, true)
    return () => { removeEventListener('resize', measure); removeEventListener('scroll', measure, true) }
  }, [open, mounted, align, width, btn])
  return (
    <>
      <button ref={btn} data-pop={id} type="button" className={`btn fpop-btn${up ? ' up' : ''} ${className}`} aria-expanded={open} aria-label={label} title={label}
        onClick={() => { if (!open) onOpen?.(); setOpen(!open) }}>{children}</button>
      {(open || mounted) && createPortal(<div className={`panel fpop${open ? '' : ' out'}`} data-pop={id} style={pos}>{panel(close)}</div>, document.body)}
    </>
  )
}

/** Nội dung panel của một hàng phim: cùng FilterBody với panel ở thanh tìm kiếm (thể loại / quốc gia / danh sách, loại phim, năm, chip) + nút do chỗ dùng truyền vào. */
function ShelfPanel({ draft, onChange, t, children }: {
  draft: Pick<ShelfCfg, 'base' | 'type' | 'year'>; onChange: (p: Partial<Pick<ShelfCfg, 'base' | 'type' | 'year'>>) => void; t: T; children: ReactNode
}) {
  const [tab, setTab] = useState<Tab>(draft.base.kind)
  const f: Filters = { q: '', ...draft }
  return (
    <FilterBody t={t} enabled tab={tab} onTab={setTab} type={draft.type} onType={(v) => onChange({ type: v })}
      isOn={(slug) => draft.base.kind === tab && draft.base.slug === slug}
      onPick={(slug, label) => onChange({ base: { kind: tab, slug, label: tab === 'list' ? '' : label } })}
      extra={<YearSec year={draft.year} ok={yearOk(f)} onChange={(y) => onChange({ year: y })} t={t} />}
      foot={<><div className="chips foot-chips"><ActiveChips f={f} t={t} set={(n) => onChange({ ...(n.type !== undefined && { type: n.type }), ...(n.year !== undefined && { year: n.year }) })} /></div><div className="row-gap" style={{ gap: 10 }}>{children}</div></>} />
  )
}

const SHELF_SUB: Record<string, 'updatedSub' | 'cinemaSub'> = { 'phim-moi-cap-nhat': 'updatedSub', 'phim-chieu-rap': 'cinemaSub' }

/** Một hàng phim ở trang chủ tìm kiếm, theo cấu hình người dùng (bộ lọc nền + loại phim); nút chỉnh mở ShelfEditor ngay dưới tiêu đề. */
function Shelf({ cfg, t }: { cfg: ShelfCfg; t: T }) {
  const qc = useQueryClient()
  const { base, type, year } = cfg
  const [draft, setDraft] = useState({ base, type, year })
  const q = useQuery({
    queryKey: ['shelf', base.kind, base.slug, type, year],
    queryFn: async (): Promise<Item[]> => {
      const f = { q: '', base, type, year }
      if (base.kind !== 'list' || !type) return (await fetchResults(f, 1, ROW_MAX, qc)).items ?? []
      // danh-sach/* không lọc được theo loại phim ở API: lấy dần từng trang (tối đa 6) và lọc ở đây cho đến khi đủ phim cho hàng
      const out: Item[] = []
      for (let p = 1; p <= 6 && out.length < ROW_MAX; p++) {
        const r = await qc.ensureQueryData({ queryKey: ['list', base.slug, p], queryFn: () => list(base.slug, p), staleTime: 5 * 60_000 })
        out.push(...(r.items ?? []).filter((i) => itemType(i) === type))
      }
      return out
    },
  })
  const staged = useStaged(`${base.kind}:${base.slug}:${type}:${year}`, q.data?.slice(0, ROW_MAX), (a) => a.map((m) => m.thumb_url))
  const title = baseLabel(base, t) + (type ? ` · ${t(kindKey(type))}` : '')
  const sub = !type && SHELF_SUB[base.slug] ? t(SHELF_SUB[base.slug]) : ''
  const more = `/tim-kiem?${toParams({ q: '', base, type, year })}`
  return (
    <section>
      <div className="section-head" style={{ marginBottom: 20 }}>
        <div className="section-title"><h2 className="h2">{title}</h2>{sub && <span className="count">{sub}</span>}</div>
        <div className="row-gap">
          <FilterPop className="filter-btn" label={t('shelfEdit')} onOpen={() => setDraft({ base, type, year })}
            panel={(close) => (
              <ShelfPanel draft={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} t={t}>
                <button type="button" className="btn danger" style={{ padding: '0 20px' }} onClick={() => removeShelf(cfg.id)}>{t('shelfRemove')}</button>
                <button type="button" className="btn primary" style={{ padding: '0 20px', fontSize: 16 }} onClick={() => { updateShelf(cfg.id, draft); close() }}>{t('apply')}</button>
              </ShelfPanel>
            )}><SettingsIcon size={16} /></FilterPop>
          <Link to={more} className="btn glass see-all">{t('seeAll')}</Link>
        </div>
      </div>
      <Staged st={staged} skeleton={<div className="grid sec"><Skeletons n={ROW_MAX} label={t('loading')} /></div>} render={(items) => items.length ? (
        <Rail n={items.length}>
          {items.map((m) => {
            const k = itemType(m)
            return <PosterCard key={m.slug} to={`/phim/${m.slug}`} thumb={m.thumb_url} name={m.name} origin={m.origin_name} sub={k ? t(kindKey(k)) : undefined} save={toEntry(m)} />
          })}
        </Rail>
      ) : <p className="muted">{t('shelfEmpty')}</p>} />
    </section>
  )
}

/**
 * Các hàng phim theo cấu hình. Thêm hàng: trong lúc chọn bộ lọc ở pop-up, cuối danh sách có một hàng skeleton đứng yên (theo bộ lọc đang chọn);
 * bấm Thêm thì hàng thật thế đúng chỗ đó, skeleton bắt đầu chuyển động rồi phim hiện ra như khi tìm kiếm. Xoá hàng thì khép lại.
 */
function Shelves({ t }: { t: T }) {
  const shelves = useShelves()
  const rows = useLingerList(shelves, 400, (s) => s.id, true)
  const initial = useRef(new Set(shelves.map((s) => s.id))) // có sẵn từ lúc vào trang → không animation mở; hàng thêm sau đó mở có animation
  const blank = { base: { kind: 'list', slug: LISTS[1].slug, label: '' }, type: null, year: null } as const
  const [draft, setDraft] = useState<Pick<ShelfCfg, 'base' | 'type' | 'year'>>(blank)
  const confirm = (close: () => void) => {
    addShelf(draft.base, draft.type, draft.year)
    close()
  }
  return (
    <>
      {rows.map(({ item, leaving }) => (
        <Reveal key={item.id} skip={initial.current.has(item.id)} leaving={leaving}>
          {/* useLingerList chỉ theo dõi id nên cấu hình mới của cùng một hàng phải lấy từ store */}
          <Shelf cfg={shelves.find((c) => c.id === item.id) ?? item} t={t} />
        </Reveal>
      ))}
      <FilterPop className="add-shelf" align="start" onOpen={() => setDraft(blank)}
        panel={(close) => (
          <ShelfPanel draft={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} t={t}>
            <button type="button" className="btn primary" style={{ padding: '0 20px', fontSize: 16 }} onClick={() => confirm(close)}>{t('shelfConfirm')}</button>
          </ShelfPanel>
        )}><PlusIcon size={18} /><span>{t('shelfAdd')}<span className="wd"> {t('shelfAddWide')}</span></span></FilterPop>
    </>
  )
}

const SIZES = [5, 10, 15, 20, 50, 100]
const MOBILE_MAX = 20
const SIZE_KEY = 'my-monitor:pagesize'
const readSize = () => { const n = +(localStorage.getItem(SIZE_KEY) ?? 0); return SIZES.includes(n) ? n : 20 }
const mq = typeof matchMedia === 'function' ? matchMedia('(max-width: 640px)') : null
const subMobile = (l: () => void) => { mq?.addEventListener('change', l); return () => mq?.removeEventListener('change', l) }

/** Công tắc chọn một trong nhiều như nav: viên thuốc trượt sang mục đang chọn. */
function TypeSwitch({ value, onChange, items, label }: { value: MovieType | null; onChange: (v: MovieType | null) => void; items: { v: MovieType | null; label: string }[]; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState({ x: 0, w: 0, on: false })
  const measure = () => {
    const a = box.current?.querySelector<HTMLElement>('.on')
    if (a) setPill({ x: a.offsetLeft, w: a.offsetWidth, on: true })
  }
  useLayoutEffect(measure, [value, items.map((i) => i.label).join()])
  useLayoutEffect(() => {
    const ro = new ResizeObserver(measure)
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="tsw" role="group" aria-label={label} ref={box}>
      <span className="tsw-pill" aria-hidden="true" style={{ transform: `translateX(${pill.x}px)`, width: pill.w, opacity: pill.on ? 1 : 0 }} />
      {items.map((i) => (
        <button key={i.v ?? 'all'} type="button" className={`tsw-i${value === i.v ? ' on' : ''}`} aria-pressed={value === i.v} onClick={() => onChange(i.v)}>{i.label}</button>
      ))}
    </div>
  )
}

function fetchResults(f: Filters, page: number, size: number, qc: QueryClient): Promise<Page> {
  const y = f.year && yearOk(f) ? +f.year : undefined
  if (f.q.trim()) return search(f.q.trim(), f.type ?? undefined, page, size, y)
  const b = f.base
  if (b?.kind === 'genre') return byGenre(b.slug, f.type ?? undefined, page, size, y)
  if (b?.kind === 'country') return byCountry(b.slug, f.type ?? undefined, page, size, y)
  // danh-sach/* không nhận limit: ghép từ các trang 20 phim, cache từng trang API để đổi cỡ trang không gọi lại.
  const slug = b?.kind === 'list' ? b.slug : f.type === 'single' ? 'phim-le' : 'phim-bo'
  return listPaged((p) => qc.ensureQueryData({ queryKey: ['list', slug, p], queryFn: () => list(slug, p), staleTime: 5 * 60_000 }), page, size)
}

export default function Search() {
  const { t } = useT()
  const saved = unwatched(useLibrary())
  const hadSaved = useRef(saved.length > 0) // có sẵn từ lúc vào trang → không cần animation mở
  useEffect(() => { if (!saved.length) hadSaved.current = false }, [saved.length])
  const [sp, setSp] = useSearchParams()
  const applied = fromParams(sp)
  const page = Math.max(1, +(sp.get('p') ?? 1) || 1)
  const [draft, setDraft] = useState<Filters>(applied)
  const [panel, setPanel] = useState(false)
  // Năm đổi từ ngoài (mở lại panel, Huỷ, xoá chip) thì ô nhập theo
  // Giữ panel trong DOM thêm 280ms sau khi đóng để chạy animation thoát (khớp .panel.out trong styles.css).
  const mounted = usePopup(panel, () => { setDraft(applied); setPanel(false) }, '.panel, .filter-btn') // Bấm ra ngoài hoặc Esc = Huỷ (bỏ bản nháp); nút Bộ lọc tự bật/tắt nên bỏ qua
  // Desktop: panel dài từ mép trái ô tìm tới mép phải nút Bộ lọc (đo từ header; mobile ẩn ô này nên không áp dụng).
  const [span, setSpan] = useState<{ left: number; width: number; top: number; ox: number; tab: number } | null>(null)
  useLayoutEffect(() => {
    if (!panel && !mounted) return
    const measure = () => {
      const a = document.querySelector<HTMLElement>('.hc-box .sb-form'), b = document.querySelector<HTMLElement>('.hc-box .filter-btn')
      if (!a?.offsetParent || !b) return setSpan(null)
      const br = b.getBoundingClientRect(), l = a.getBoundingClientRect().left
      // top: cách đáy nút 10px (khoảng hở dưới ô tìm; phần kính của nút kéo dài xuống 10px đó nên vẫn dính liền, xem .filter-btn::before ở styles.css); ox: panel "mọc" ra từ tâm nút (transform-origin)
      setSpan({ left: l, width: br.right - l, top: br.bottom + 10, tab: br.width, ox: br.left + br.width / 2 - l })
    }
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [panel, mounted])
  const [tab, setTab] = useState<Tab>('genre')
  const spKey = sp.toString()
  // Giữ nguyên ô đang gõ nếu chỉ khác khoảng trắng đầu/cuối (URL luôn lưu từ khoá đã trim), tránh nuốt dấu cách giữa lúc gõ.
  useEffect(() => setDraft((d) => { const f = fromParams(sp); return d.q.trim() === f.q ? { ...f, q: d.q } : f }), [spKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // Tìm khi ngừng gõ 400ms, không cần Enter. Chỉ Enter / nút Tìm / Áp dụng mới ghi vào "Tìm gần đây" (khỏi lưu từng đoạn gõ dở).
  useEffect(() => {
    const q = draft.q.trim()
    if (q === applied.q.trim()) return
    const id = setTimeout(() => setSp(toParams({ ...applied, q, base: q ? null : applied.base })), 400)
    return () => clearTimeout(id)
  }, [draft.q]) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (n: Partial<Filters>) => setDraft((d) => ({ ...d, ...n }))
  const kw = applied.q.trim()
  const hasApplied = !!(kw || applied.base || applied.type)
  // Chỉ danh-sach/* bỏ qua `type`; tìm từ khoá, thể loại, quốc gia đều lọc ở server.
  const clientType = !!applied.type && !kw && applied.base?.kind === 'list'

  const qc = useQueryClient()
  const [pref, setPref] = useState(readSize)
  const mobile = useSyncExternalStore(subMobile, () => !!mq?.matches)
  // Mobile chỉ có tới 20; lưu lựa chọn gốc để quay lại desktop vẫn giữ.
  const size = mobile ? Math.min(pref, MOBILE_MAX) : pref
  const setSize = (n: number) => {
    setPref(n); localStorage.setItem(SIZE_KEY, String(n))
    setSp(toParams(applied)) // về trang 1
  }

  const results = useQuery({
    queryKey: ['results', applied, page, size],
    queryFn: () => fetchResults(applied, page, size, qc),
    enabled: hasApplied,
    placeholderData: (prev) => prev,
  })

  const commit = (f: Filters) => {
    setSp(toParams(f))
    setPanel(false)
  }
  const goPage = (p: number) => {
    setSp(toParams(applied, p))
    window.scrollTo({ top: 0 })
  }
  // Áp dụng ngay khi bỏ một chip / đổi loại phim ở hàng đã áp dụng.
  const setApplied = (n: Partial<Filters>) => setSp(toParams({ ...applied, ...n }))
  // Nút ✕ ở ô tìm chỉ xoá chữ, giữ nguyên bộ lọc (thể loại / quốc gia / loại phim).
  const clearText = () => { patch({ q: '' }); setSp(toParams({ ...applied, q: '' })); focusInput() }
  const clearAll = () => { setDraft({ q: '', base: null, type: null, year: null }); setSp(new URLSearchParams()) }

  // Trong một trang: năm mới nhất trước, cùng năm thì điểm cao trước (API không hỗ trợ sắp xếp, nên chỉ sắp trong trang đang xem).
  // Dữ liệu hiển thị đi qua useStaged: hiện cái cũ nhoè dần → skeleton → cái mới (placeholderData chỉ giữ cái cũ trong lúc tải, không đưa ra màn hình)
  const staged = useStaged(hasApplied ? `${spKey}|${size}` : '', results.data && !results.isPlaceholderData ? results.data : undefined, (d: Page) => (d.items ?? []).map((m) => m.thumb_url))
  const pageData = staged.shown
  const itemsOf = (p: Page | undefined) => (p?.items ?? []).filter((i) => !clientType || itemType(i) === applied.type)
    .sort((a, b) => (b.year || 0) - (a.year || 0) || +(b.tmdb?.vote_average ?? 0) - +(a.tmdb?.vote_average ?? 0))
  const items = itemsOf(pageData)
  const pg = pageData?.pagination
  const draftCount = (draft.q.trim() ? 1 : 0) + (draft.base ? 1 : 0) + (draft.type ? 1 : 0) + (draft.year && yearOk(draft) ? 1 : 0)
  const empty = pageData && items.length === 0
  // Đưa phân trang lên Header (thanh nổi ở desktop, nằm trong thanh nav ở mobile).
  useEffect(() => {
    // Chỉ cho chọn tới cỡ đầu tiên chứa hết kết quả (hơn nữa chỉ tốn thêm lần gọi API mà không đổi gì); vẫn hiện khi chỉ có 1 trang để đổi cỡ lại được.
    const totalItems = pg?.totalItems ?? 0
    const sizes: { n: number; pages: number }[] = []
    for (const n of SIZES) {
      if (mobile && n > MOBILE_MAX) break
      sizes.push({ n, pages: Math.ceil(totalItems / n) })
      if (n >= totalItems) break
    }
    // hasApplied: placeholderData giữ kết quả cũ sau khi xoá tìm kiếm, không có cờ này thanh phân trang còn kẹt ở trang chủ tìm kiếm.
    setPager(hasApplied && pg && totalItems > SIZES[0] && !empty
      ? { page, total: Math.max(pg.totalPages, 1), count: items.length, all: clientType ? items.length : totalItems, go: goPage, size, sizes, setSize }
      : null)
  }, [hasApplied, pg?.totalPages, pg?.totalItems, page, items.length, empty, spKey, size, mobile]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setPager(null), [])
  const focusInput = () => [...document.querySelectorAll<HTMLInputElement>('.sb-input')].find((i) => i.offsetParent)?.focus()

  // Ô tìm + nút bộ lọc dùng ở hai chỗ: header (desktop) và thanh kính phía trên trang (mobile); CSS ẩn bản không dùng.
  const field = (
    <form className="sb-form" role="search" onSubmit={(e) => { e.preventDefault(); commit(draft) }}>
      <SearchIcon size={16} />
      <input className="sb-input" value={draft.q} onChange={(e) => patch(e.target.value ? { q: e.target.value, base: null } : { q: '' })} aria-label={t('searchLabel')}
        placeholder={draft.base ? t('searchReplaces', { x: baseLabel(draft.base, t) }) : t('searchPlaceholder')} />
      {draft.q && (
        <button type="button" className="btn round" onClick={clearText} aria-label={t('clearSearch')} title={t('clearSearch')}><CloseIcon size={12} /></button>
      )}
    </form>
  )
  const filterBtn = (
    <button type="button" className="btn filter-btn" onClick={() => setPanel(!panel)} aria-expanded={panel} aria-label={t('openFilters')}>
      <FilterIcon size={16} /><span className="lbl">{t('filters')}</span>{draftCount > 0 && <span className="badge">{draftCount}</span>}
    </button>
  )
  // Hàng chip bộ lọc + số kết quả: cố định cùng header (desktop) / thanh kính (mobile), chỉ phim cuộn bên dưới.
  const resultsBar = hasApplied && (
    <>
      <div className="chips"><ActiveChips f={applied} set={setApplied} t={t} removable={false} /></div>
      {pg && !empty && <span className="count">{t('results', { n: clientType ? items.length : pg.totalItems })}</span>}
    </>
  )
  const headerSearch = (
    <div className="hc-box">
      {field}
      {filterBtn}
    </div>
  )

  return (
    <div className="search-page">
      <Header logo={false} center={headerSearch} sub={resultsBar || undefined} />
      <section className="search-top">
        <div className="search-bar-m"><div className="sbm-row">{field}{filterBtn}</div>{resultsBar && <div className="rbar">{resultsBar}</div>}</div>

        {(panel || mounted) && (
          <div className={`panel${panel ? '' : ' out'}`} style={span ? { left: span.left, width: span.width, top: span.top, maxHeight: `calc(100vh - ${span.top + 24}px)`, transformOrigin: `${span.ox}px 0`, ['--tab-w' as string]: `${span.tab}px` } : undefined}>
            <FilterBody t={t} enabled={panel} tab={tab} onTab={setTab} type={draft.type} onType={(v) => patch({ type: v })}
              isOn={(slug) => draft.base?.kind === tab && draft.base.slug === slug}
              onPick={(slug, label, wasOn) => patch(wasOn ? { base: null } : { base: { kind: tab, slug, label }, q: '' })}
              extra={
              <YearSec year={draft.year} ok={yearOk(draft)} onChange={(y) => patch({ year: y })} t={t} />
              }
              foot={<>
              <div className="chips foot-chips"><ActiveChips f={draft} set={patch} t={t} /></div>
              <div className="row-gap" style={{ gap: 10 }}>
                <button type="button" className="btn" style={{ padding: '0 20px' }} onClick={() => { setDraft(applied); setPanel(false) }}>{t('cancel')}</button>
                <button type="button" className="btn primary" style={{ padding: '0 20px', fontSize: 16 }} onClick={() => commit(draft)}>{t('apply')}{draftCount > 0 && <span className="m-only">&nbsp;({draftCount})</span>}</button>
              </div>
              </>} />
          </div>
        )}
      </section>

      {/* Cả trang cuộn; header kính dính ở trên nên phim trượt xuống dưới nó. */}
      <div className="search-scroll">
        <Swap k={hasApplied ? 'r' : 'h'}>{hasApplied ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <QueryState loading={false} error={results.isError} retry={() => results.refetch()} />
            {clientType && items.length > 0 && <p className="count">{t('typeFilterNote')}</p>}
            <Staged st={staged} skeleton={<div className="grid big"><Skeletons n={Math.min(size, 12)} label={t('loading')} /></div>} render={(d) => {
              const its = itemsOf(d)
              return its.length === 0 ? (
                <div className="noresult">
                  <h1>{kw ? t('noResultsTitleQ', { q: kw }) : t('noResultsTitle')}</h1>
                  <p>{t('noResultsHint')}</p>
                  <div className="row-gap" style={{ marginTop: 8 }}>
                    {kw
                      ? <button type="button" className="btn primary tall" onClick={() => { clearAll(); focusInput() }}>{t('retrySearch')}</button>
                      : <button type="button" className="btn primary tall" onClick={clearAll}>{t('clearFilters')}</button>}
                    <button type="button" className="btn tall" onClick={() => { setTab('genre'); setPanel(true) }}>{t('browseGenres')}</button>
                  </div>
                </div>
              ) : (
                <div className="grid big">
                  {its.map((m) => {
                    const vote = +(m.tmdb?.vote_average ?? 0)
                    return (
                      <PosterCard key={m.slug} to={`/phim/${m.slug}`} thumb={m.thumb_url} name={m.name} origin={m.origin_name} showAltTitle save={toEntry(m)}
                        detail={<>{m.year || ''}{m.year && vote > 0 ? ' · ' : ''}{vote > 0 && <b className="vote">{vote.toFixed(1)}</b>}</>} />
                    )
                  })}
                </div>
              )
            }} />
          </section>
        ) : (
          <div className="search-sections">
            <SavedRow saved={saved} skip={hadSaved.current} t={t} />
            <Shelves t={t} />
          </div>
        )}</Swap>
      </div>
    </div>
  )
}
