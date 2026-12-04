import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Header from '../components/Header'
import { PlayIcon } from '../components/Icons'
import { formatClock, titles, useT } from '../i18n'
import { list } from '../api/movies'
import { unwatched, useLibrary } from '../store/library'

export default function Home() {
  const { t, lang } = useT()
  const lib = useLibrary()
  const saved = unwatched(lib)
  // Hero: tối đa 3 phim đang coi dở, thiếu thì bù bằng phim mới cập nhật. Thanh dưới tiêu đề chạy 6s rồi chuyển slide (xem .dots b);
  // rê chuột vào thì animation tạm dừng, giảm chuyển động thì không tự chuyển.
  const resumes = lib.history.filter((h) => !h.done).slice(0, 3)
  const latest = useQuery({ queryKey: ['list', 'phim-moi-cap-nhat', 1], queryFn: () => list('phim-moi-cap-nhat') })
  const items = latest.data?.items ?? []
  const slides = [
    ...resumes.map((r) => ({
      key: r.slug,
      to: `/phim/${r.slug}/${r.ep}`,
      backdrop: r.backdrop,
      ...titles(r, lang),
      label: r.type === 'series' ? t('heroResume', { ep: r.epName }) : t('heroResumeSingle'),
      cta: r.type === 'series' ? t('resumeEp', { ep: r.epName }) : t('resumeMovie'),
      progress: { sec: r.watchedSec, total: r.durationSec } as { sec: number; total: number } | null,
    })),
    ...items.filter((m) => !resumes.some((r) => r.slug === m.slug)).slice(0, Math.max(0, 3 - resumes.length)).map((m) => ({
      key: m.slug,
      to: `/phim/${m.slug}`,
      backdrop: typeof m.poster_url === 'string' && m.poster_url ? m.poster_url : m.thumb_url, // API đôi khi trả {} cho poster_url
      ...titles(m, lang),
      label: t('heroNew'),
      cta: t('watchNow'),
      progress: null as { sec: number; total: number } | null,
    })),
  ]
  const [pick, setPick] = useState(0)
  const [paused, setPaused] = useState(false)
  const n = slides.length
  const hero = slides[pick % Math.max(n, 1)]

  const strip = saved.length
    ? { title: t('watchLater'), more: '/cua-toi', movies: saved.slice(0, 4).map((m) => ({ ...m, thumb: m.thumb })) }
    : { title: t('heroNew'), more: '/tim-kiem', movies: items.slice(1, 5).map((m) => ({ slug: m.slug, name: m.name, origin: m.origin_name, thumb: m.thumb_url })) }

  return (
    <div className="hero">
      {hero && <img key={hero.key} className="hero-bg" src={hero.backdrop} alt="" />}
      <div className="hero-shade" />
      <Header />
      <main className="hero-main">
        {hero ? (
          <section style={{ maxWidth: 680 }} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
            <span className="eyebrow">{hero.label}</span>
            <h1 className="hero-title">{hero.main}</h1>
            <div className="hero-play">
              <Link to={hero.to} className="play" aria-label={hero.cta}><PlayIcon size={34} /></Link>
              <div className="progress">
                <span style={{ font: "600 20px var(--body)" }}>{hero.cta}</span>
                {hero.progress && hero.progress.total > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <span style={{ color: 'var(--gold)', fontWeight: 600 }}>~{formatClock(hero.progress.sec)}</span>
                    <div className="bar"><i style={{ width: `${Math.min(100, (hero.progress.sec / hero.progress.total) * 100)}%` }} /></div>
                    <span style={{ color: 'var(--soft)' }}>{formatClock(hero.progress.total)}</span>
                  </div>
                )}
              </div>
            </div>
            {n > 1 && (
              <div className={`dots${paused ? ' paused' : ''}`} role="tablist">
                {slides.map((sl, k) => (
                  <button key={sl.key} type="button" role="tab" className={k === pick % n ? 'on' : ''} aria-selected={k === pick % n}
                    aria-label={sl.main} onClick={() => setPick(k)}>
                    <i>{k === pick % n && <b onAnimationEnd={() => setPick((p) => (p + 1) % n)} />}</i>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <p className="muted" role="status">{latest.isError ? t('error') : t('loading')}</p>
        )}

        {strip.movies.length > 0 && (
          <section aria-label={strip.title}>
            <div className="section-head" style={{ marginBottom: 14 }}>
              <span className="eyebrow" style={{ color: 'var(--soft)' }}>{strip.title}</span>
              <Link to={strip.more} className="btn small">{t('seeAll')}</Link>
            </div>
            <div className="later-strip">
              {strip.movies.map((m) => (
                <Link key={m.slug} to={`/phim/${m.slug}`}>
                  <img src={m.thumb} alt={titles(m, lang).main} loading="lazy" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
