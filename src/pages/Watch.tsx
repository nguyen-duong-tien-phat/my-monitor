import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Header from '../components/Header'
import { QueryState } from '../components/State'
import { BookmarkIcon, CinemaIcon, ExpandIcon, NextIcon, PrevIcon, GlobeIcon, ShrinkIcon, TagIcon } from '../components/Icons'
import { useSlot } from '../components/PlayerHost'
import { titles, useT, type T } from '../i18n'
import { detail, durationSec, type Movie } from '../api/movies'
import { toggleSaved, useLibrary, type Entry } from '../store/library'
import { closePlayer, enterWatch, expand, getPlayer, minimize, play, setCinema, usePlayer } from '../store/player'

const MAX_CAST = 5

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

  const dur = durationSec(movie?.time)
  const isLast = idx === eps.length - 1 && (!total || eps.length >= total)
  useEffect(() => {
    if (!entry || !movie) return
    if (!cur) return closePlayer()
    play({
      src: cur.link_embed, to: `/phim/${slug}/${cur.slug}`,
      track: { entry, ep: { slug: cur.slug, name: cur.name }, epTotal: total, durationSec: dur, isLast, onEnd: idx < eps.length - 1 ? () => { if (!getPlayer().mini) go(idx + 1) } : undefined }, // mini: không kéo người dùng về trang xem
    })
  }, [movie, cur?.link_embed, cur?.slug, cur?.name, total, dur, isLast]) // eslint-disable-line react-hooks/exhaustive-deps

  const title = movie ? titles(movie) : null
  useEffect(() => { if (title) document.title = `${title.main} · ${t('appName')}` }, [title?.main, t])

  const go = (i: number) => nav(`/phim/${slug}/${eps[i].slug}`)
  const isSaved = saved.some((s) => s.slug === slug)

  if (!movie) {
    return (
      <div className="fit-page">
        <Header />
        <main className="page">
          {q.isError
            ? <div className="empty"><b>{t('notFoundTitle')}</b><Link to="/tim-kiem" className="btn primary">{t('backToSearch')}</Link></div>
            : <QueryState loading error={false} retry={() => q.refetch()} />}
        </main>
      </div>
    )
  }

  const saveButton = (
    <button type="button" className={`btn save ${isSaved ? 'on' : ''}`} aria-pressed={isSaved} aria-label={isSaved ? t('watchLaterSaved') : t('watchLater')} onClick={() => toggleSaved(entry!)}>
      <BookmarkIcon size={14} fill={isSaved ? 'currentColor' : 'none'} /><span className="lbl">{isSaved ? t('watchLaterSaved') : t('watchLater')}</span>
    </button>
  )
  const timeLabel = movie.time ? (/^\d+$/.test(movie.time) ? t('minutes', { n: movie.time }) : movie.time) : null
  const chips = (
    <div className="chips">
      {movie.category.map((c) => (
        <Link key={c.slug} className="chip genre" to={`/tim-kiem?bk=genre&bs=${c.slug}&bl=${encodeURIComponent(c.name)}`}><TagIcon size={15} />{c.name}</Link>
      ))}
      {movie.country.map((c) => (
        <Link key={c.slug} className="chip country" to={`/tim-kiem?bk=country&bs=${c.slug}&bl=${encodeURIComponent(c.name)}`}><GlobeIcon size={15} />{c.name}</Link>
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
    +(movie.tmdb?.vote_average ?? 0) > 0 ? `TMDB ${movie.tmdb.vote_average}` : null,
  ].filter(Boolean).join(' · ')

  const upcoming = total && total > eps.length && total <= 500 ? total - eps.length : 0
  // Phim chỉ có 1 tập (phim lẻ…): không cần chuyển tập, và không cần cột tập nếu cũng không có server khác / tập sắp ra.
  const oneEp = eps.length <= 1
  const solo = oneEp && servers.length <= 1 && !upcoming

  return (
    <div className="fit-page watch-page">
      <Header />
      <div className="watch" style={solo ? { gridTemplateColumns: 'minmax(0,1fr)' } : undefined}>
        <main className="watch-main">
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
              {!mini && <button type="button" className="btn" onClick={() => setCinema(!cinema)} aria-pressed={cinema}><CinemaIcon size={14} />{t('cinema')}</button>}
              <button type="button" className="btn d-only" onClick={mini ? expand : minimize}>
                {mini ? <ExpandIcon size={14} /> : <ShrinkIcon size={14} />}{mini ? t('expand') : t('minimize')}
              </button>
              {saveButton}
            </div>
          </div>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <h1 className="watch-title">{title!.main}</h1>
              <p className="muted" style={{ marginTop: 8 }}>{meta}</p>
            </div>
            {chips}
            {movie.content && <p className="synopsis">{stripHtml(movie.content)}</p>}
          </section>
        </main>

        {!solo && (
          <aside className="aside">
            <div className="aside-head">
              <b>{t('episodes')}</b>
            </div>
            {servers.length > 1 && (
              <div className="seg" role="group">
                {servers.map((s, i) => (
                  <button key={s.name} type="button" className={`server${s === server ? ' on' : ''}`} aria-pressed={s === server} onClick={() => setServerIdx(i)}>{s.name}</button>
                ))}
              </div>
            )}
            <div className="eps">
              {eps.map((e, i) => (
                <button key={e.slug} type="button" aria-label={t('episodeN', { n: e.name })} aria-current={e === cur ? 'true' : undefined}
                  className={`ep${e === cur ? ' cur' : i < idx ? ' seen' : ''}`} onClick={() => go(i)}>
                  {e.name}
                  {upcoming > 0 && i === eps.length - 1 && e !== cur && <span className="new" aria-hidden="true" />}
                </button>
              ))}
              {Array.from({ length: upcoming }, (_, i) => (
                <button key={`soon${i}`} type="button" className="ep soon" disabled aria-label={t('episodeN', { n: eps.length + i + 1 })}>{eps.length + i + 1}</button>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}

function People({ movie, t }: { movie: Movie; t: T }) {
  const cast = movie.actor.filter(Boolean)
  const rest = cast.length - MAX_CAST
  if (!movie.director.length && !cast.length) return null
  return (
    <dl className="people">
      {movie.director.length > 0 && <><dt>{t('director')}</dt><dd>{movie.director.join(', ')}</dd></>}
      {cast.length > 0 && (
        <>
          <dt>{t('cast')}</dt>
          <dd>{cast.slice(0, MAX_CAST).join(', ')}{rest > 0 && <span className="muted">{t('andOthers', { n: rest })}</span>}</dd>
        </>
      )}
    </dl>
  )
}

/** `content` từ API có thể chứa thẻ HTML; hiển thị dạng text, không render HTML. */
const stripHtml = (s: string) => new DOMParser().parseFromString(s, 'text/html').body.textContent ?? ''
