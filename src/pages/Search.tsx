import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import Header from '../components/Header'
import PosterCard from '../components/PosterCard'
import { QueryState } from '../components/State'
import { CloseIcon, FilmIcon, FilterIcon, GlobeIcon, ListIcon, SearchIcon, TagIcon } from '../components/Icons'
import { kindKey, useT, type T } from '../i18n'
import { LISTS, byCountry, byGenre, countries, genres, itemType, list, listPaged, search, type MovieType, type Page } from '../api/movies'
import { unwatched, useLibrary, type Recent } from '../store/library'
import { setPager } from '../store/pager'

type Base = NonNullable<Recent['base']>
type Tab = Base['kind']
interface Filters { q: string; base: Base | null; type: MovieType | null }

const fromParams = (sp: URLSearchParams): Filters => {
  const kind = sp.get('bk') as Tab | null, slug = sp.get('bs')
  const type = sp.get('t')
  return {
    q: sp.get('q') ?? '',
    base: kind && slug ? { kind, slug, label: sp.get('bl') ?? slug } : null,
    type: type === 'series' || type === 'single' ? type : null,
  }
}
const toParams = (f: Filters, page = 1) => {
  const p = new URLSearchParams()
  if (f.q.trim()) p.set('q', f.q.trim())
  if (f.base) { p.set('bk', f.base.kind); p.set('bs', f.base.slug); p.set('bl', f.base.label) }
  if (f.type) p.set('t', f.type)
  if (page > 1) p.set('p', String(page))
  return p
}
/** Nhãn hiển thị của bộ lọc nền; "danh sách" lưu slug nên dịch theo ngôn ngữ hiện tại. */
const baseLabel = (b: Base, t: T) => (b.kind === 'list' ? t(LISTS.find((l) => l.slug === b.slug)?.label ?? 'listUpdated') : b.label)

// Kiểu hiển thị của từng loại chip (màu, icon, class) — khớp mockup.
const KIND = {
  kw: { cls: '', icon: <SearchIcon size={15} /> },
  genre: { cls: 'genre', icon: <TagIcon size={15} /> },
  country: { cls: 'country', icon: <GlobeIcon size={15} /> },
  list: { cls: 'list', icon: <ListIcon size={15} /> },
} as const

function Chip({ kind, label, onRemove, removeLabel, tag }: { kind: keyof typeof KIND; label: string; onRemove?: () => void; removeLabel?: string; tag?: ReactNode }) {
  return (
    <span className={`chip ${KIND[kind].cls}`}>
      {KIND[kind].icon}<span>{label}</span>
      {onRemove && <button type="button" onClick={onRemove} aria-label={removeLabel}><CloseIcon size={12} /></button>}
      {tag}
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
  const ty = (mini: boolean) => (showType && f.type ? <TypeChip type={f.type} t={t} mini={mini} onRemove={() => set({ type: null })} /> : null)
  // Loại phim nằm gọn trong chip chính (từ khoá / bộ lọc nền) như mockup; chỉ có loại phim thì tự đứng một chip.
  return (
    <>
      {kw && <Chip kind="kw" label={kw} onRemove={() => set({ q: '' })} removeLabel={t('removeKeyword')} tag={f.base ? null : ty(true)} />}
      {f.base && <Chip kind={f.base.kind} label={baseLabel(f.base, t)}
        onRemove={() => set({ base: null })} removeLabel={t('removeX', { x: baseLabel(f.base, t) })} tag={ty(true)} />}
      {!kw && !f.base && ty(false)}
    </>
  )
}

/** Hàng phim gợi ý ở trạng thái chưa tìm: lấy trang 1 của một danh sách có sẵn của API. */
function Shelf({ slug, title, sub, t }: { slug: string; title: string; sub: string; t: T }) {
  const q = useQuery({ queryKey: ['list', slug, 1], queryFn: () => list(slug) })
  const items = (q.data?.items ?? []).slice(0, 6)
  if (!items.length) return null
  const more = `/tim-kiem?${toParams({ q: '', base: { kind: 'list', slug, label: title }, type: null })}`
  return (
    <section>
      <div className="section-head" style={{ marginBottom: 20 }}>
        <div className="section-title"><h2 className="h2">{title}</h2><span className="count">{sub}</span></div>
        <Link to={more} className="btn small">{t('seeAll')}</Link>
      </div>
      <div className="grid sec">
        {items.map((m) => {
          const k = itemType(m)
          return <PosterCard key={m.slug} to={`/phim/${m.slug}`} thumb={m.thumb_url} name={m.name} origin={m.origin_name} sub={k ? t(kindKey(k)) : undefined} />
        })}
      </div>
    </section>
  )
}

const SIZES = [5, 10, 15, 20, 50, 100]
const MOBILE_MAX = 20
const SIZE_KEY = 'my-monitor:pagesize'
const readSize = () => { const n = +(localStorage.getItem(SIZE_KEY) ?? 0); return SIZES.includes(n) ? n : 20 }
const mq = typeof matchMedia === 'function' ? matchMedia('(max-width: 640px)') : null
const subMobile = (l: () => void) => { mq?.addEventListener('change', l); return () => mq?.removeEventListener('change', l) }

function fetchResults(f: Filters, page: number, size: number, qc: QueryClient): Promise<Page> {
  if (f.q.trim()) return search(f.q.trim(), page, size)
  const b = f.base
  if (b?.kind === 'genre') return byGenre(b.slug, f.type ?? undefined, page, size)
  if (b?.kind === 'country') return byCountry(b.slug, f.type ?? undefined, page, size)
  // danh-sach/* không nhận limit: ghép từ các trang 20 phim, cache từng trang API để đổi cỡ trang không gọi lại.
  const slug = b?.kind === 'list' ? b.slug : f.type === 'single' ? 'phim-le' : 'phim-bo'
  return listPaged((p) => qc.ensureQueryData({ queryKey: ['list', slug, p], queryFn: () => list(slug, p), staleTime: 5 * 60_000 }), page, size)
}

export default function Search() {
  const { t } = useT()
  const saved = unwatched(useLibrary())
  const [sp, setSp] = useSearchParams()
  const applied = fromParams(sp)
  const page = Math.max(1, +(sp.get('p') ?? 1) || 1)
  const [draft, setDraft] = useState<Filters>(applied)
  const [panel, setPanel] = useState(false)
  // Giữ panel trong DOM thêm 250ms sau khi đóng để chạy animation thoát (khớp .panel.out trong styles.css).
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    if (panel) return setMounted(true)
    const id = setTimeout(() => setMounted(false), 250)
    return () => clearTimeout(id)
  }, [panel])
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
  const clientType = !!applied.type && (!!kw || applied.base?.kind === 'list')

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
  const opts = useQuery({
    queryKey: [tab],
    queryFn: tab === 'genre' ? genres : countries,
    enabled: panel && tab !== 'list',
    staleTime: Infinity,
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
  const clearAll = () => { setDraft({ q: '', base: null, type: null }); setSp(new URLSearchParams()) }

  const items = (results.data?.items ?? []).filter((i) => !clientType || itemType(i) === applied.type)
  const pg = results.data?.pagination
  const tabs: { id: Tab; label: string; dot: string }[] = [
    { id: 'genre', label: t('tabGenre'), dot: 'var(--genre)' },
    { id: 'country', label: t('tabCountry'), dot: 'var(--country)' },
    { id: 'list', label: t('tabList'), dot: 'var(--list)' },
  ]
  const options: { slug: string; label: string }[] = tab === 'list'
    ? LISTS.map((l) => ({ slug: l.slug, label: t(l.label) }))
    : (opts.data ?? []).map((o) => ({ slug: o.slug, label: o.name }))
  const draftCount = (draft.q.trim() ? 1 : 0) + (draft.base ? 1 : 0) + (draft.type ? 1 : 0)
  const locked = !!draft.base
  const empty = results.data && items.length === 0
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
    setPager(pg && totalItems > SIZES[0] && !empty
      ? { page, total: Math.max(pg.totalPages, 1), count: items.length, all: clientType ? items.length : totalItems, go: goPage, size, sizes, setSize }
      : null)
  }, [pg?.totalPages, pg?.totalItems, page, items.length, empty, spKey, size, mobile]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setPager(null), [])
  const focusInput = () => [...document.querySelectorAll<HTMLInputElement>('.sb-input')].find((i) => i.offsetParent)?.focus()

  // Ô tìm + nút bộ lọc dùng ở hai chỗ: header (desktop) và thanh kính phía trên trang (mobile); CSS ẩn bản không dùng.
  const field = (
    <form className="sb-form" role="search" onSubmit={(e) => { e.preventDefault(); commit(draft) }}>
      <input className="sb-input" value={draft.q} onChange={(e) => patch({ q: e.target.value })} disabled={locked} aria-label={t('searchLabel')}
        placeholder={locked ? t('searchLocked', { x: baseLabel(draft.base!, t) }) : t('searchPlaceholder')} />
      {(hasApplied || draftCount > 0) && (
        <button type="button" className="btn round" onClick={clearAll} aria-label={t('clearSearch')} title={t('clearSearch')}><CloseIcon size={18} /></button>
      )}
    </form>
  )
  const filterBtn = (
    <button type="button" className="btn filter-btn" onClick={() => setPanel(!panel)} aria-expanded={panel} aria-label={t('openFilters')}>
      <FilterIcon size={16} /><span className="lbl">{t('filters')}</span>{draftCount > 0 && <span className="badge">{draftCount}</span>}
    </button>
  )
  const headerSearch = (
    <div className="hc-box">
      {field}
      <div className="hc-chips">
        {draft.base && <Chip kind={draft.base.kind} label={baseLabel(draft.base, t)} />}
        {draft.type && <TypeChip type={draft.type} t={t} mini={false} />}
      </div>
      {filterBtn}
    </div>
  )

  return (
    <div className="search-page">
      <Header center={headerSearch} />
      <section className="search-top">
        <div className="search-bar-m">{field}{filterBtn}</div>

        {(panel || mounted) && (
          <div className={`panel${panel ? '' : ' out'}`}>
            <div>
              <div className="step"><i>1</i>{t('filterBy')}</div>
              <div className="chips tabs">
                {tabs.map((x) => (
                  <button key={x.id} type="button" className={`btn tabbtn${tab === x.id ? ' on' : ''}`} onClick={() => setTab(x.id)}>
                    {draft.base?.kind === x.id && <span className="dot" style={{ background: x.dot }} />}{x.label}
                  </button>
                ))}
              </div>
              <div className="opts" role="group" aria-label={tabs.find((x) => x.id === tab)!.label}>
                {opts.isLoading && tab !== 'list' && <span className="muted">{t('loading')}</span>}
                {opts.isError && <button type="button" className="btn small" onClick={() => opts.refetch()}>{t('retry')}</button>}
                {options.map((o) => {
                  const on = draft.base?.kind === tab && draft.base.slug === o.slug
                  return (
                    <button key={o.slug} type="button" className={`opt ${tab}${on ? ' on' : ''}`} aria-pressed={on}
                      onClick={() => patch(on ? { base: null } : { base: { kind: tab, slug: o.slug, label: o.label }, q: '' })}>
                      <span className="opt-l">{o.label}</span>{on && <CloseIcon size={12} />}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="step two"><i>2</i><span className="d-only">{t('addType')}</span><span className="m-only">{t('typeLabel')}</span></div>
              <div className="chips types">
                <button type="button" className={`typeopt all${!draft.type ? ' on' : ''}`} onClick={() => patch({ type: null })}>{t('all')}</button>
                {(['series', 'single'] as const).map((k) => (
                  <button key={k} type="button" className={`typeopt${draft.type === k ? ' on' : ''}`} aria-pressed={draft.type === k}
                    onClick={() => patch({ type: draft.type === k ? null : k })}>{t(kindKey(k))}</button>
                ))}
              </div>
            </div>

            <div className="panel-foot">
              <div className="chips foot-chips"><ActiveChips f={draft} set={patch} t={t} /></div>
              <div className="row-gap" style={{ gap: 10 }}>
                <button type="button" className="btn" style={{ padding: '0 20px' }} onClick={() => { setDraft(applied); setPanel(false) }}>{t('cancel')}</button>
                <button type="button" className="btn primary" style={{ padding: '0 20px', fontSize: 16 }} onClick={() => commit(draft)}>{t('apply')}{draftCount > 0 && <span className="m-only">&nbsp;({draftCount})</span>}</button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Cả trang cuộn; header kính dính ở trên nên phim trượt xuống dưới nó. */}
      <div className="search-scroll">
        {hasApplied ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="section-head">
              <div className="chips">
                <ActiveChips f={applied} set={setApplied} t={t} showType={false} />
                <button type="button" className={`pill${!applied.type ? ' on' : ''}`} onClick={() => setApplied({ type: null })}>{t('all')}</button>
                {(['series', 'single'] as const).map((k) => (
                  <button key={k} type="button" className={`pill${applied.type === k ? ' on' : ''}`} aria-pressed={applied.type === k}
                    onClick={() => setApplied({ type: applied.type === k ? null : k })}>{t(kindKey(k))}</button>
                ))}
              </div>
              {pg && !empty && <span className="count">{t('results', { n: clientType ? items.length : pg.totalItems })}</span>}
            </div>
            <QueryState loading={results.isLoading} error={results.isError} retry={() => results.refetch()} />
            {clientType && items.length > 0 && <p className="count">{t('typeFilterNote')}</p>}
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
            ) : results.data && (
              <div className="grid big" style={{ opacity: results.isPlaceholderData ? .5 : 1 }}>
                {items.map((m) => {
                  const vote = +(m.tmdb?.vote_average ?? 0)
                  return (
                    <PosterCard key={m.slug} to={`/phim/${m.slug}`} thumb={m.thumb_url} name={m.name} origin={m.origin_name} showAltTitle
                      detail={<>{m.year || ''}{m.year && vote > 0 ? ' · ' : ''}{vote > 0 && <b className="vote">{vote.toFixed(1)}</b>}</>} />
                  )
                })}
              </div>
            )}
          </section>
        ) : (
          <div className="search-sections">
            {saved.length > 0 && (
              <section>
                <div className="section-head" style={{ marginBottom: 20 }}>
                  <div className="section-title"><h2 className="h2">{t('savedTitle')}</h2><span className="count">{t(saved.length === 1 ? 'nMovies1' : 'nMovies', { n: saved.length })}</span></div>
                  <Link to="/cua-toi" className="btn small">{t('seeAll')}</Link>
                </div>
                <div className="grid sec">
                  {saved.slice(0, 6).map((m) => (
                    <PosterCard key={m.slug} to={`/phim/${m.slug}`} thumb={m.thumb} name={m.name} origin={m.origin} sub={t(kindKey(m.type))} />
                  ))}
                </div>
              </section>
            )}
            <Shelf slug="phim-moi-cap-nhat" title={t('listUpdated')} sub={t('updatedSub')} t={t} />
            <Shelf slug="phim-chieu-rap" title={t('listCinema')} sub={t('cinemaSub')} t={t} />
          </div>
        )}
      </div>
    </div>
  )
}
