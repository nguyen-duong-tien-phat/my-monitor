import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Header from '../components/Header'
import { BookmarkIcon, CinemaIcon, ExpandIcon, NextIcon, PlayIcon, PrevIcon, GlobeIcon, ShrinkIcon, TagIcon } from '../components/Icons'
import { useSlot } from '../components/PlayerHost'
import { titles, useT, type T } from '../i18n'
import { detail, durationSec, stripHtml, type Movie } from '../api/movies'
import { useBoot } from '../hooks/useBoot'
import { toggleSaved, useLibrary, type Entry } from '../store/library'
import { closePlayer, endPlayback, enterWatch, expand, getPlayer, minimize, play, setCinema, usePlayer } from '../store/player'

const MAX_CAST = 5
const GROUP_DESKTOP = 36, GROUP_MOBILE = 16 // số tập mỗi nhóm; phim dài thì chia nhóm để không phải cuộn, mobile ít hơn cho khỏi dài
const LONG_SYNOPSIS = 180 // mô tả dài hơn mức này thì gập lại, có nút Xem thêm

export default function Watch() {
  const { slug = '', tap } = useParams()
  const { t } = useT()
  const nav = useNavigate()
  const { saved, history } = useLibrary()
  const q = useQuery({ queryKey: ['movie', slug], queryFn: () => detail(slug) })
  const [serverIdx, setServerIdx] = useState(0)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const { mini, cinema } = usePlayer()
  useSlot(slot)
  useEffect(() => setServerIdx(0), [slug])
  // Rời trang xem thì video tự thu nhỏ thành mini player.
  useEffect(enterWatch, [])

  const movie = q.data?.movie
  // Skeleton tải trang chạy trọn một lượt (tối thiểu BOOT_MS) rồi nội dung rõ dần; khung phát (nằm đè lên trang) ẩn theo qua class trên <html>.
  // Đã có dữ liệu trong cache lúc vào trang (quay lại phim đã xem) thì bỏ qua skeleton.
  const cached = useRef(!!q.data)
  const bootMin = useBoot(cached.current ? 0 : 1600)
  const [revealed, setRevealed] = useState(cached.current)
  const seen = useRef(slug)
  useEffect(() => { // sang phim khác (cùng route) thì chạy lại skeleton, trừ khi phim đó đã có trong cache
    if (seen.current === slug) return
    seen.current = slug
    cached.current = false
    setRevealed(false)
  }, [slug])
  useEffect(() => {
    if (!movie || bootMin) return
    const id = requestAnimationFrame(() => setRevealed(true))
    return () => cancelAnimationFrame(id)
  }, [movie, bootMin])
  useEffect(() => {
    const el = document.documentElement
    if (!revealed) { el.classList.add('watch-boot'); return }
    el.classList.remove('watch-boot')
    if (cached.current) return // vào từ cache (vd. mở lại từ mini): khung phát tự chạy transition, không chồng thêm hiệu ứng hiện
    el.classList.add('watch-reveal')
    const id = setTimeout(() => el.classList.remove('watch-reveal'), 1000)
    return () => clearTimeout(id)
  }, [revealed])
  useEffect(() => () => document.documentElement.classList.remove('watch-boot', 'watch-reveal'), [])
  const servers = q.data?.servers ?? []
  const server = servers[serverIdx] ?? servers[0]
  const eps = server?.episodes ?? []
  const entry: Entry | null = movie ? {
    slug: movie.slug, name: movie.name, origin: movie.origin_name,
    thumb: movie.thumb_url, backdrop: movie.poster_url, type: movie.type,
  } : null
  const resumeEp = history.find((h) => h.slug === slug)?.ep
  const cur = eps.find((e) => e.slug === tap) ?? eps.find((e) => e.slug === resumeEp) ?? eps[0]
  const idx = cur ? eps.indexOf(cur) : -1
  const total = parseInt(movie?.episode_total ?? '', 10) || null
  // Nhóm tập đang mở: tự theo tập đang xem, bấm nhóm khác để xem tập khác mà không đổi tập.
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 640px)').matches)
  useEffect(() => {
    const m = matchMedia('(max-width: 640px)'), on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  const PER_GROUP = narrow ? GROUP_MOBILE : GROUP_DESKTOP
  const curGroup = Math.max(0, Math.floor(idx / PER_GROUP))
  const [group, setGroup] = useState(curGroup)
  useEffect(() => setGroup(curGroup), [curGroup, slug])
  const away = group !== curGroup // nút "Về tập N" hiện khi đang xem nhóm khác
  const [descOpen, setDescOpen] = useState(false)
  useEffect(() => setDescOpen(false), [slug])

  const dur = durationSec(movie?.time)
  const isLast = idx === eps.length - 1 && (!total || eps.length >= total)
  useEffect(() => {
    if (!entry || !movie) return
    if (!cur) return closePlayer()
    play({
      src: cur.link_embed, to: `/phim/${slug}/${cur.slug}`,
      track: { entry, ep: { slug: cur.slug, name: cur.name }, epTotal: total, durationSec: dur, isLast, onEnd: idx < eps.length - 1 ? () => { if (!getPlayer().mini) go(idx + 1) } : isLast ? endPlayback : undefined }, // mini: không kéo người dùng về trang xem
    })
  }, [movie, cur?.link_embed, cur?.slug, cur?.name, total, dur, isLast]) // eslint-disable-line react-hooks/exhaustive-deps

  const title = movie ? titles(movie) : null
  useEffect(() => { if (title) document.title = `${title.main} · ${t('appName')}` }, [title?.main, t])

  const go = (i: number) => nav(`/phim/${slug}/${eps[i].slug}`)
  const isSaved = saved.some((s) => s.slug === slug)

  if (!movie) {
    return (
      <div className="fit-page watch-page booting">
        <Header />
        {q.isError ? (
          <main className="page">
            <div className="empty"><b>{t('notFoundTitle')}</b><Link to="/tim-kiem" className="btn primary">{t('backToSearch')}</Link></div>
            <button type="button" className="btn" onClick={() => q.refetch()}>{t('retry')}</button>
          </main>
        ) : (
          <div className="watch solo-skel"><WatchSkel label={t('loading')} /></div>
        )}
      </div>
    )
  }

  const saveButton = (
    <button type="button" className={`btn save ${isSaved ? 'on' : ''}`} aria-pressed={isSaved} aria-label={isSaved ? t('watchLaterSaved') : t('watchLater')} title={isSaved ? t('watchLaterSaved') : t('watchLater')} onClick={() => toggleSaved(entry!)}>
      <BookmarkIcon size={16} fill={isSaved ? 'currentColor' : 'none'} />
    </button>
  )
  const timeLabel = movie.time ? (/^\d+$/.test(movie.time) ? t('minutes', { n: movie.time }) : movie.time) : null
  const chips = (
    <div className="chips">
      {movie.category.map((c) => (
        <Link key={c.slug} className="chip genre" to={`/tim-kiem?bk=genre&bs=${c.slug}&bl=${encodeURIComponent(c.name)}`}><TagIcon size={13} />{c.name}</Link>
      ))}
      {movie.country.map((c) => (
        <Link key={c.slug} className="chip country" to={`/tim-kiem?bk=country&bs=${c.slug}&bl=${encodeURIComponent(c.name)}`}><GlobeIcon size={13} />{c.name}</Link>
      ))}
    </div>
  )

  // Chưa có tập (trailer, sắp chiếu): màn "chưa có tập" theo mockup
  if (!cur) {
    return (
      <>
        <Header />
        <main className="page" style={{ gap: 32 }}>
          <div className="noep">
            <img className="noep-poster" src={movie.thumb_url} alt={title!.main} />
            <div className="noep-main">
              <div>
                <h1 className="noep-title">{title!.main}</h1>
                <p className="muted" style={{ marginTop: 10 }}>{[title!.sub, movie.year || null, timeLabel].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="empty" style={{ padding: '40px 32px', gap: 12 }}>
                <b style={{ fontSize: 28 }}>{t('noEpTitle')}</b>
                <p style={{ fontSize: 16 }}>{t('noEpHint')}</p>
                <div className="row-gap" style={{ marginTop: 12 }}>
                  <button type="button" className="btn primary tall" onClick={() => toggleSaved(entry!)} aria-pressed={isSaved}>
                    <BookmarkIcon size={15} fill={isSaved ? 'currentColor' : 'none'} />{isSaved ? t('watchLaterSaved') : t('watchLater')}
                  </button>
                  <Link to="/tim-kiem" className="btn tall">{t('findOther')}</Link>
                </div>
              </div>
              {chips}
              <People movie={movie} t={t} />
            </div>
          </div>
        </main>
      </>
    )
  }

  const meta = [
    title!.sub, movie.year || null, timeLabel,
    movie.type === 'series' ? (total ? t('epMeta', { ep: cur.name, total }) : t('epMetaNoTotal', { ep: cur.name })) : null,
  ].filter(Boolean).join(' · ')

  const upcoming = total && total > eps.length && total <= 500 ? total - eps.length : 0
  // Phim chỉ có 1 tập (phim lẻ…): không cần chuyển tập, và không cần cột tập nếu cũng không có server khác / tập sắp ra.
  const oneEp = eps.length <= 1
  const allCount = eps.length + upcoming
  const groups = Math.ceil(allCount / PER_GROUP)
  const lo = group * PER_GROUP, hi = Math.min(allCount, lo + PER_GROUP)
  const tmdb = +(movie.tmdb?.vote_average ?? 0) > 0 ? String(movie.tmdb.vote_average) : null
  const synopsis = movie.content ? stripHtml(movie.content) : ''
  const longSynopsis = synopsis.length > LONG_SYNOPSIS
  const solo = oneEp && servers.length <= 1 && !upcoming

  return (
    <div className={`fit-page watch-page${revealed ? '' : ' booting'}`}>
      <Header />
      <div className="watch">
        <main className="watch-main boot-in">
          <div className={`player${mini ? ' docked' : ''}`} ref={setSlot}>
            {!mini && (
              <button type="button" className="m-min" aria-label={t('minimize')} title={t('minimize')} onClick={() => { minimize(); nav('/tim-kiem') }}>
                <ShrinkIcon size={16} />
              </button>
            )}
            {mini && (
              <>
                <img src={movie.poster_url} alt="" />
                <div className="docked-body">
                  <b>{t('docked')}</b>
                  <button type="button" className="btn primary" onClick={expand}><ExpandIcon size={14} />{t('miniOpen')}</button>
                </div>
              </>
            )}
          </div>
          <div className="bar-row">
            {oneEp ? <span /> : (
              <div className="row-gap">
                <button type="button" className="btn" onClick={() => go(idx - 1)} disabled={idx <= 0}><PrevIcon size={14} />{t('prevEp')}</button>
                <button type="button" className="btn primary" onClick={() => go(idx + 1)} disabled={idx >= eps.length - 1}>{t('nextEp')}<NextIcon size={14} /></button>
              </div>
            )}
            <div className="row-gap">
              {!mini && <button type="button" className="btn ico" onClick={() => setCinema(!cinema)} aria-pressed={cinema} aria-label={t('cinema')} title={t('cinema')}><CinemaIcon size={16} /></button>}
              <button type="button" className="btn ico d-only" onClick={mini ? expand : minimize} aria-label={mini ? t('expand') : t('minimize')} title={mini ? t('expand') : t('minimize')}>
                {mini ? <ExpandIcon size={16} /> : <ShrinkIcon size={16} />}
              </button>
              {saveButton}
            </div>
          </div>
          {!solo && (
          <section className="eps-sec">
            <div className="aside-head">
              <div className="eps-title">
                <b>{t('episodes')}</b>
                {!oneEp && <span className="count">{t('epsProgress', { n: eps.length, total: allCount, ep: cur.name })}</span>}
                {groups > 1 && ( // luôn có mặt (chỉ mờ đi) để hiện/ẩn không làm đẩy nội dung
                  <button type="button" className={`btn jump${away ? ' in' : ''}`} tabIndex={away ? 0 : -1} aria-hidden={!away} onClick={() => setGroup(curGroup)}><PlayIcon size={12} />{t('backToEp', { n: cur.name })}</button>
                )}
              </div>
              <div className="eps-ctl">
                {groups > 1 && (
                  <div className="seg" role="group" aria-label={t('episodeGroups')}>
                    {Array.from({ length: groups }, (_, g) => (
                      <button key={g} type="button" className={`server${g === group ? ' on' : ''}${g === curGroup ? ' here' : ''}`} aria-pressed={g === group} onClick={() => setGroup(g)}>
                        {g * PER_GROUP + 1}–{Math.min(allCount, (g + 1) * PER_GROUP)}
                      </button>
                    ))}
                  </div>
                )}
                {servers.length > 1 && (
                  <div className="seg" role="group">
                    {servers.map((s, i) => (
                      <button key={s.name} type="button" className={`server${s === server ? ' on' : ''}`} aria-pressed={s === server} onClick={() => setServerIdx(i)}>{s.name}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="eps">
              {Array.from({ length: hi - lo }, (_, k) => {
                const i = lo + k, e = eps[i]
                if (!e) return <button key={`soon${i}`} type="button" className="ep soon" disabled aria-label={t('episodeN', { n: i + 1 })}>{i + 1}</button>
                return (
                  <button key={e.slug} type="button" aria-label={t('episodeN', { n: e.name })} aria-current={e === cur ? 'true' : undefined}
                    className={`ep${e === cur ? ' cur' : i < idx ? ' seen' : ''}`} onClick={() => go(i)}>
                    {e.name}
                    {upcoming > 0 && i === eps.length - 1 && e !== cur && <span className="new" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </section>
          )}
        </main>

        <aside className="aside boot-in">
          <section className="info">
            <div className="watch-head">
              <h1 className="watch-title">{title!.main}</h1>
              <p className="muted" style={{ marginTop: 8 }}>{meta}</p>
            </div>
            <div className="info-body">
            {chips}
            {synopsis && (
              <div className="synopsis-box">
                <p className={`synopsis${longSynopsis && !descOpen ? ' clamp' : ''}`}>{synopsis}</p>
                {longSynopsis && (
                  <button type="button" className="more" aria-expanded={descOpen} onClick={() => setDescOpen(!descOpen)}>
                    {descOpen ? t('seeLess') : t('seeMore')}<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ transform: descOpen ? 'rotate(180deg)' : undefined }}><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                )}
              </div>
            )}
            <People movie={movie} t={t} tmdb={tmdb} />
            </div>
          </section>
        </aside>
        <WatchSkel />
      </div>
    </div>
  )
}

/** Skeleton tải trang xem phim, cùng bố cục thật: khung phát = đốm sáng trôi, các nút/chip = viền phát sáng, tập = sóng, tên/mô tả = thanh nở dần / quét ngang. */
function WatchSkel({ label }: { label?: string }) {
  const d = (ms: number) => ({ animationDelay: `${ms}ms` })
  return (
    <div className="watch-skel" aria-hidden={label ? undefined : true} role={label ? 'status' : undefined} aria-label={label}>
      <div className="ws-main">
        <div className="ws-player"><i /><i /></div>
        <div className="ws-bar"><div><b style={d(350)} /><b style={d(700)} /></div><div><b style={d(1050)} /><b style={d(1400)} /></div></div>
        <div className="ws-eps-head"><i className="sk-bar" style={{ width: 150, height: 22 }} /><b style={{ ...d(600), width: 210 }} /></div>
        <div className="ws-eps">{Array.from({ length: 30 }, (_, i) => <span key={i} style={d((i % 15) * 90 + Math.floor(i / 15) * 90)} />)}</div>
      </div>
      <div className="ws-aside">
        <div><i className="sk-bar" style={{ width: '85%' }} /><i className="sk-bar" style={{ width: '60%', marginTop: 8, ...d(200) }} /><i className="sk-bar" style={{ width: '70%', height: 14, marginTop: 14, ...d(400) }} /></div>
        <div className="ws-chips">{[92, 80, 88].map((w, i) => <b key={i} style={{ width: w, ...d(220 * (i + 1)) }} />)}</div>
        <div className="ws-lines">{[100, 100, 96, 62].map((w, i) => <i key={i} style={{ width: `${w}%`, ...d(260 * (i + 1)) }} />)}</div>
        <div className="ws-dl">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ ...(i % 2 ? { width: '60%' } : null), ...d(300 + i * 300) }} />)}</div>
        <b className="ws-btn" style={d(900)} />
      </div>
    </div>
  )
}

function People({ movie, t, tmdb }: { movie: Movie; t: T; tmdb?: string | null }) {
  const cast = movie.actor.filter(Boolean)
  const rest = cast.length - MAX_CAST
  if (!movie.director.length && !cast.length && !tmdb) return null
  return (
    <dl className="people">
      {movie.director.length > 0 && <><dt>{t('director')}</dt><dd>{movie.director.join(', ')}</dd></>}
      {cast.length > 0 && (
        <>
          <dt>{t('cast')}</dt>
          <dd>{cast.slice(0, MAX_CAST).join(', ')}{rest > 0 && <span className="muted">{t('andOthers', { n: rest })}</span>}</dd>
        </>
      )}
      {tmdb && <><dt>{t('tmdbScore')}</dt><dd><b className="vote">{tmdb}</b> / 10</dd></>}
    </dl>
  )
}
