import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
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
function ActiveChips({ f, set, t, showType = true }: { f: Filters; set: (n: Partial<Filters>) => void; t: T; showType?: boolean }) {
  const kw = f.q.trim()
  return (
    <>
      {kw && <Chip kind="kw" label={kw} onRemove={() => set({ q: '' })} removeLabel={t('removeKeyword')} />}
      {f.base && <Chip kind={f.base.kind} label={baseLabel(f.base, t)} onRemove={() => set({ base: null })} removeLabel={t('removeX', { x: baseLabel(f.base, t) })} />}
      {showType && f.type && <TypeChip type={f.type} t={t} mini={false} onRemove={() => set({ type: null })} />}
      {f.year && yearOk(f) && <Chip kind="year" label={f.year} onRemove={() => set({ year: null })} removeLabel={t('removeX', { x: f.year })} />}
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

/** Danh sách có phần tử bị gỡ thì giữ nó thêm `ms` (đánh dấu `leaving`) để chạy animation thoát, rồi mới bỏ. Phần tử mới chèn lên đầu (`append`: xuống cuối). */
function useLingerList<T>(items: T[], ms: number, keyOf: (i: T) => string, append = false) {
  const [list, setList] = useState(() => items.map((item) => ({ item, leaving: false })))
  const key = items.map(keyOf).join()
  useEffect(() => {
    const cur = new Map(items.map((i) => [keyOf(i), i]))
    setList((prev) => {
      const old = new Set(prev.map((p) => keyOf(p.item)))
      const added = items.filter((i) => !old.has(keyOf(i))).map((item) => ({ item, leaving: false }))
      const kept = prev.map((p) => (cur.has(keyOf(p.item)) ? { item: cur.get(keyOf(p.item))!, leaving: false } : { ...p, leaving: true }))
      return append ? [...kept, ...added] : [...added, ...kept]
    })
    const id = setTimeout(() => setList((prev) => prev.filter((p) => !p.leaving)), ms)
    return () => clearTimeout(id)
  }, [key, ms]) // eslint-disable-line react-hooks/exhaustive-deps
  return list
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
    const id = setTimeout(() => setGhost(null), 260)
    return () => clearTimeout(id)
  }, [ghost])
  return <div className="swap">{ghost && <div className="leave" aria-hidden="true" inert>{ghost}</div>}{children}</div>
}

const STAGE_OUT_MS = 260
const STAGE_SKEL_MS = 500

/**
 * Trình tự tải: phim đang hiện nhoè dần thành skeleton → skeleton giữ tối thiểu STAGE_SKEL_MS (kể cả khi tải xong ngay) → phim mới rõ dần.
 * `key` đổi = một lần tải mới (rỗng = chưa có gì để hiện); `fresh` là dữ liệu của đúng key đó, undefined khi chưa có.
 */
function useStaged<T>(key: string, fresh: T | undefined) {
  const [shown, setShown] = useState<T>()
  const [phase, setPhase] = useState<'skel' | 'out' | 'show'>('skel')
  const [minDone, setMinDone] = useState(false)
  const cur = useRef({ shown, phase })
  cur.current = { shown, phase }
  useEffect(() => {
    setMinDone(false)
    const timers: ReturnType<typeof setTimeout>[] = []
    const skel = () => { setPhase('skel'); timers.push(setTimeout(() => setMinDone(true), STAGE_SKEL_MS)) }
    if (!key) { setShown(undefined); skel() }
    else if (cur.current.shown !== undefined && cur.current.phase !== 'skel') { setPhase('out'); timers.push(setTimeout(skel, STAGE_OUT_MS)) }
    else skel()
    return () => timers.forEach(clearTimeout)
  }, [key])
  useEffect(() => {
    if (key && phase === 'skel' && minDone && fresh !== undefined) { setShown(fresh); setPhase('show') }
  }, [key, phase, minDone, fresh])
  return { shown, phase }
}

/** Khung hiển thị theo `phase` của useStaged; phần "main" giữ nguyên chỗ từ show sang out nên thẻ không bị dựng lại. */
function StageView({ phase, skeleton, children }: { phase: 'skel' | 'out' | 'show'; skeleton: ReactNode; children: ReactNode }) {
  return (
    <div className={`stage ${phase}`}>
      {phase !== 'skel' && <div key="m" className="stage-main">{children}</div>}
      {phase !== 'show' && <div key="s" className="stage-skel">{skeleton}</div>}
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
 * Pop-up chọn bộ lọc của một hàng phim: cùng `.panel` (kính, animation mở/đóng, bottom sheet trên mobile) và FilterBody với nút Bộ lọc ở thanh tìm kiếm,
 * mọc ra từ nút `anchor` (nút ⚙ của hàng, hoặc nút Thêm hàng). Chỉ sửa nháp, nút Áp dụng bên dưới mới ghi. Nút mở phải có `data-pop={id}`.
 */
function ShelfPopup({ id, anchor, align, open, onClose, base, type, onChange, t, lead, children }: {
  id: string; anchor: RefObject<HTMLElement | null>; align: 'start' | 'end'; open: boolean; onClose: () => void
  base: ShelfCfg['base']; type: ShelfCfg['type']; onChange: (p: Partial<Pick<ShelfCfg, 'base' | 'type'>>) => void
  t: T; lead?: ReactNode; children?: ReactNode
}) {
  const mounted = usePopup(open, onClose, `[data-pop="${id}"]`)
  const [tab, setTab] = useState<Tab>(base.kind)
  useEffect(() => { if (open) setTab(base.kind) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pos, setPos] = useState<React.CSSProperties | undefined>()
  useLayoutEffect(() => {
    if (!open && !mounted) return
    const measure = () => {
      const el = anchor.current
      if (!el || innerWidth <= 640) return setPos(undefined) // mobile: bottom sheet theo CSS
      const r = el.getBoundingClientRect(), width = Math.min(960, innerWidth - 32)
      const left = Math.max(16, Math.min(align === 'end' ? r.right - width : r.left, innerWidth - width - 16))
      const below = innerHeight - r.bottom > 380 || r.top < innerHeight - r.bottom // đủ chỗ phía dưới thì mở xuống, không thì mở lên
      const ox = r.left + r.width / 2 - left
      setPos(below
        ? { left, width, top: r.bottom + 10, maxHeight: `calc(100vh - ${r.bottom + 34}px)`, transformOrigin: `${ox}px 0` }
        : { left, width, top: 'auto', bottom: innerHeight - r.top + 10, maxHeight: `calc(100vh - ${innerHeight - r.top + 34}px)`, transformOrigin: `${ox}px 100%` })
    }
    measure()
    addEventListener('resize', measure)
    addEventListener('scroll', measure, true)
    return () => { removeEventListener('resize', measure); removeEventListener('scroll', measure, true) }
  }, [open, mounted, align, anchor])
  if (!open && !mounted) return null
  return createPortal(
    <div className={`panel${open ? '' : ' out'}`} data-pop={id} style={pos}>
      <FilterBody t={t} enabled={open} tab={tab} onTab={setTab} type={type} onType={(v) => onChange({ type: v })}
        isOn={(slug) => base.kind === tab && base.slug === slug}
        onPick={(slug, label) => onChange({ base: { kind: tab, slug, label: tab === 'list' ? '' : label } })}
        foot={<><div>{lead}</div><div className="row-gap" style={{ gap: 10 }}>{children}</div></>} />
    </div>,
    document.body,
  )
}

const SHELF_SUB: Record<string, 'updatedSub' | 'cinemaSub'> = { 'phim-moi-cap-nhat': 'updatedSub', 'phim-chieu-rap': 'cinemaSub' }

/** Một hàng phim ở trang chủ tìm kiếm, theo cấu hình người dùng (bộ lọc nền + loại phim); nút chỉnh mở ShelfEditor ngay dưới tiêu đề. */
function Shelf({ cfg, t }: { cfg: ShelfCfg; t: T }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const { base, type } = cfg
  const gear = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState({ base, type })
  const toggle = () => { if (!open) setDraft({ base, type }); setOpen(!open) }
  const q = useQuery({
    queryKey: ['shelf', base.kind, base.slug, type],
    queryFn: () => fetchResults({ q: '', base, type, year: null }, 1, ROW_MAX, qc),
  })
  // danh-sach/* không lọc được theo loại phim ở API nên lọc ở đây
  const staged = useStaged(`${base.kind}:${base.slug}:${type}`, q.data && (q.data.items ?? []).filter((i) => !type || itemType(i) === type).slice(0, ROW_MAX))
  const items = staged.shown ?? []
  const title = baseLabel(base, t) + (type ? ` · ${t(kindKey(type))}` : '')
  const sub = !type && SHELF_SUB[base.slug] ? t(SHELF_SUB[base.slug]) : ''
  const more = `/tim-kiem?${toParams({ q: '', base, type, year: null })}`
  return (
    <section>
      <div className="section-head" style={{ marginBottom: 20 }}>
        <div className="section-title"><h2 className="h2">{title}</h2>{sub && <span className="count">{sub}</span>}</div>
        <div className="row-gap">
          <button ref={gear} data-pop={cfg.id} type="button" className={`btn small ico${open ? ' on' : ''}`} aria-pressed={open} aria-label={t('shelfEdit')} title={t('shelfEdit')} onClick={toggle}><SettingsIcon size={16} /></button>
          <Link to={more} className="btn small">{t('seeAll')}</Link>
        </div>
      </div>
      <ShelfPopup id={cfg.id} anchor={gear} align="end" open={open} onClose={() => setOpen(false)} base={draft.base} type={draft.type} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} t={t}
        lead={<button type="button" className="btn small danger" onClick={() => removeShelf(cfg.id)}>{t('shelfRemove')}</button>}>
        <button type="button" className="btn" style={{ padding: '0 20px' }} onClick={() => setOpen(false)}>{t('cancel')}</button>
        <button type="button" className="btn primary" style={{ padding: '0 20px', fontSize: 16 }} onClick={() => { updateShelf(cfg.id, draft); setOpen(false) }}>{t('apply')}</button>
      </ShelfPopup>
      <StageView phase={staged.phase} skeleton={<div className="grid sec"><Skeletons n={ROW_MAX} label={t('loading')} /></div>}>
        {items.length ? (
          <Rail n={items.length}>
            {items.map((m, i) => {
              const k = itemType(m)
              return <PosterCard key={m.slug} index={i} to={`/phim/${m.slug}`} thumb={m.thumb_url} name={m.name} origin={m.origin_name} sub={k ? t(kindKey(k)) : undefined} save={toEntry(m)} />
            })}
          </Rail>
        ) : <p className="muted">{t('shelfEmpty')}</p>}
      </StageView>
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
  const initial = useRef(new Set(shelves.map((s) => s.id))) // có sẵn từ lúc vào trang (hoặc vừa thay chỗ hàng nháp) → không animation mở
  const [adding, setAdding] = useState(false)
  const addBtn = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState<Pick<ShelfCfg, 'base' | 'type'>>({ base: { kind: 'list', slug: LISTS[1].slug, label: '' }, type: null })
  const [pending, setPending] = useState(false) // hàng nháp còn trên màn hình (kể cả lúc đang khép lại khi Huỷ)
  useEffect(() => {
    if (adding) return setPending(true)
    const id = setTimeout(() => setPending(false), 400)
    return () => clearTimeout(id)
  }, [adding])
  const confirm = () => {
    initial.current.add(addShelf(draft.base, draft.type))
    setPending(false)
    setAdding(false)
  }
  return (
    <>
      {rows.map(({ item, leaving }) => (
        <Reveal key={item.id} skip={initial.current.has(item.id)} leaving={leaving}>
          <Shelf cfg={item} t={t} />
        </Reveal>
      ))}
      {pending && (
        <Reveal skip={false} leaving={!adding}>
          <section>
            <div className="section-head" style={{ marginBottom: 20 }}>
              <div className="section-title"><h2 className="h2">{baseLabel(draft.base, t) + (draft.type ? ` · ${t(kindKey(draft.type))}` : '')}</h2></div>
            </div>
            <div className="grid sec still"><Skeletons n={ROW_MAX} label={t('loading')} /></div>
          </section>
        </Reveal>
      )}
      <button ref={addBtn} data-pop="add-shelf" type="button" className={`btn tall add-shelf${adding ? ' on' : ''}`} aria-expanded={adding} onClick={() => setAdding(!adding)}><PlusIcon size={16} />{t('shelfAdd')}</button>
      <ShelfPopup id="add-shelf" anchor={addBtn} align="start" open={adding} onClose={() => setAdding(false)} base={draft.base} type={draft.type} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} t={t}>
        <button type="button" className="btn" style={{ padding: '0 20px' }} onClick={() => setAdding(false)}>{t('cancel')}</button>
        <button type="button" className="btn primary" style={{ padding: '0 20px', fontSize: 16 }} onClick={confirm}>{t('shelfConfirm')}</button>
      </ShelfPopup>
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
  const [yrText, setYrText] = useState('')
  // Năm đổi từ ngoài (mở lại panel, Huỷ, xoá chip) thì ô nhập theo
  useEffect(() => { if (draft.year) setYrText(draft.year); else setYrText((v) => (v.length === 4 ? '' : v)) }, [draft.year])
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
      // top: ngay dưới nút Bộ lọc; ox: panel "mọc" ra từ tâm nút (transform-origin)
      setSpan({ left: l, width: br.right - l, top: br.bottom, tab: br.width, ox: br.left + br.width / 2 - l })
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
  const staged = useStaged(hasApplied ? `${spKey}|${size}` : '', results.data && !results.isPlaceholderData ? results.data : undefined)
  const pageData = staged.shown
  const items = (pageData?.items ?? []).filter((i) => !clientType || itemType(i) === applied.type)
    .sort((a, b) => (b.year || 0) - (a.year || 0) || +(b.tmdb?.vote_average ?? 0) - +(a.tmdb?.vote_average ?? 0))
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
      <div className="chips"><ActiveChips f={applied} set={setApplied} t={t} /></div>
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
      <Header center={headerSearch} sub={resultsBar || undefined} />
      <section className="search-top">
        <div className="search-bar-m"><div className="sbm-row">{field}{filterBtn}</div>{resultsBar && <div className="rbar">{resultsBar}</div>}</div>

        {(panel || mounted) && (
          <div className={`panel${panel ? '' : ' out'}`} style={span ? { left: span.left, width: span.width, top: span.top, maxHeight: `calc(100vh - ${span.top + 24}px)`, transformOrigin: `${span.ox}px 0`, ['--tab-w' as string]: `${span.tab}px` } : undefined}>
            <FilterBody t={t} enabled={panel} tab={tab} onTab={setTab} type={draft.type} onType={(v) => patch({ type: v })}
              isOn={(slug) => draft.base?.kind === tab && draft.base.slug === slug}
              onPick={(slug, label, wasOn) => patch(wasOn ? { base: null } : { base: { kind: tab, slug, label }, q: '' })}
              extra={
              <div className="year-sec">
                <label className="step" htmlFor="year-input">{t('yearLabel')}</label>
                <div className="yr-field">
                  {/* 4 ô số: một input thật (gõ, dán, xoá) phủ lên 4 ô hiển thị. Đủ 4 số trong 1900 → năm nay mới lọc */}
                  <div className={`yr-cells${yearOk(draft) ? '' : ' off'}`}>
                    {[0, 1, 2, 3].map((i) => <span key={i} className={`yr-cell${yrText[i] ? ' f' : ''}${i === yrText.length ? ' cur' : ''}`}>{yrText[i] ?? ''}</span>)}
                    <input id="year-input" className="yr-input" inputMode="numeric" autoComplete="off" maxLength={4} disabled={!yearOk(draft)} value={yrText} aria-label={t('yearLabel')}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, '')
                        setYrText(v)
                        if (!v) patch({ year: null })
                        else if (v.length === 4 && +v >= 1900 && +v <= THIS_YEAR) patch({ year: v })
                        else if (draft.year) patch({ year: null })
                      }} />
                  </div>
                  {(yrText || draft.year) && <button type="button" className="yr-clear" aria-label={t('removeX', { x: t('yearLabel') })} onClick={() => { setYrText(''); patch({ year: null }) }}><CloseIcon size={12} /></button>}
                </div>
                <p className="muted year-hint">{t('yearHint')}</p>
              </div>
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
            <StageView phase={staged.phase} skeleton={<div className="grid big"><Skeletons n={Math.min(size, 12)} label={t('loading')} /></div>}>
            {empty ? (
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
                {items.map((m, i) => {
                  const vote = +(m.tmdb?.vote_average ?? 0)
                  return (
                    <PosterCard key={m.slug} index={i} to={`/phim/${m.slug}`} thumb={m.thumb_url} name={m.name} origin={m.origin_name} showAltTitle save={toEntry(m)}
                      detail={<>{m.year || ''}{m.year && vote > 0 ? ' · ' : ''}{vote > 0 && <b className="vote">{vote.toFixed(1)}</b>}</>} />
                  )
                })}
              </div>
            )}
            </StageView>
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
