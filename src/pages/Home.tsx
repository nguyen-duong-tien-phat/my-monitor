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
  // Tối đa 3 phim đang coi dở, chuyển qua lại bằng dấu gạch dưới tiêu đề.
  const resumes = lib.history.filter((h) => !h.done).slice(0, 3)
  const [pick, setPick] = useState(0)
  const resume = resumes[Math.min(pick, resumes.length - 1)]
  const latest = useQuery({ queryKey: ['list', 'phim-moi-cap-nhat', 1], queryFn: () => list('phim-moi-cap-nhat') })
  const items = latest.data?.items ?? []

  // Hero: phim đang coi dở, không có thì phim mới cập nhật nhất.
  const hero = resume
    ? {
        to: `/phim/${resume.slug}/${resume.ep}`,
        backdrop: resume.backdrop,
        ...titles(resume, lang),
        label: resume.type === 'series' ? t('heroResume', { ep: resume.epName }) : t('heroResumeSingle'),
        cta: resume.type === 'series' ? t('resumeEp', { ep: resume.epName }) : t('resumeMovie'),
        progress: { sec: resume.watchedSec, total: resume.durationSec },
      }
    : items[0] && {
        to: `/phim/${items[0].slug}`,
        backdrop: items[0].poster_url,
        ...titles(items[0], lang),
        label: t('heroNew'),
        cta: t('watchNow'),
        progress: null,
      }

  const strip = saved.length
    ? { title: t('watchLater'), more: '/cua-toi', movies: saved.slice(0, 4).map((m) => ({ ...m, thumb: m.thumb })) }
    : { title: t('heroNew'), more: '/tim-kiem', movies: items.slice(1, 5).map((m) => ({ slug: m.slug, name: m.name, origin: m.origin_name, thumb: m.thumb_url })) }

  return (
    <div className="hero">
      {hero && <img className="hero-bg" src={hero.backdrop} alt="" />}
      <div className="hero-shade" />
      <Header />
      <main className="hero-main">
        {hero ? (
          <section style={{ maxWidth: 680 }}>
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
            {resumes.length > 1 && (
              <div className="dots" role="tablist">
                {resumes.map((r, k) => (
                  <button key={r.slug} type="button" role="tab" className={k === pick ? 'on' : ''} aria-selected={k === pick}
                    aria-label={titles(r, lang).main} onClick={() => setPick(k)}><i /></button>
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
