import { useState } from 'react'
import { Link } from 'react-router-dom'
import Header from '../components/Header'
import PosterCard from '../components/PosterCard'
import { CloseIcon } from '../components/Icons'
import { formatClock, kindKey, relativeDay, titles, useT } from '../i18n'
import { clearDone, clearHistory, removeHistory, removeSaved, unwatched, useLibrary, type Hist } from '../store/library'

export default function Profile() {
  const { t, lang } = useT()
  const lib = useLibrary()
  const { history } = lib
  const saved = unwatched(lib)
  const [tab, setTab] = useState<'saved' | 'hist'>('saved') // chỉ dùng ở mobile: hai cột xếp thành hai tab

  const meta = (h: Hist) => {
    if (h.done) return `${t(kindKey(h.type))} · ${t('histDone')}`
    const time = formatClock(h.watchedSec)
    if (h.type === 'single') return t('histSingle', { t: time })
    return h.epTotal ? t('histEp', { ep: h.epName, total: h.epTotal, t: time }) : t('histEpNoTotal', { ep: h.epName, t: time })
  }

  return (
    <div className="fit-page">
      <Header />
      <div className="page-title">
        <div className="section-title">
          <h1 className="h2" style={{ fontSize: 'clamp(28px, 5vh, 40px)' }}>{t('mineTitle')}</h1>
          <span className="muted">{t('mineSub')}</span>
        </div>
      </div>

      <div className="mine-tabs" role="tablist">
        {([['saved', t('savedTitle')], ['hist', t('watchedTitle')]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <main className={`mine t-${tab}`}>
          <section>
            <div className="section-title">
              <h2 className="h2">{t('savedTitle')}</h2>
              {saved.length > 0 && <span className="count">{t(saved.length === 1 ? 'nMovies1' : 'nMovies', { n: saved.length })}</span>}
            </div>
            {saved.length ? (
              <div className="grid scroll-y">
                {saved.map((m) => (
                  <PosterCard key={m.slug} to={`/phim/${m.slug}`} thumb={m.thumb} name={m.name} origin={m.origin}
                    sub={t(kindKey(m.type))} onRemove={() => removeSaved(m.slug)}
                    removeLabel={t('removeFromList', { name: titles(m, lang).main })} />
                ))}
              </div>
            ) : (
              <div className="empty">
                <b>{t('noSavedTitle')}</b>
                <p>{t('noSavedHint')}</p>
                <Link to="/tim-kiem" className="btn primary" style={{ marginTop: 8 }}>{t('findMovies')}</Link>
              </div>
            )}
          </section>

          <section>
            <div className="section-head">
              <h2 className="h2">{t('watchedTitle')}</h2>
              <div className="row-gap" style={{ gap: 8 }}>
                {history.some((h) => h.done) && <button type="button" className="btn small on" onClick={clearDone}>{t('clearDone')}</button>}
                {history.length > 0 && <button type="button" className="btn small danger" onClick={clearHistory}>{t('clearAll')}</button>}
              </div>
            </div>
            {history.length ? (
              <div className="rows scroll-y">
                {history.map((h) => {
                  const title = titles(h, lang).main
                  const pct = h.done ? 100 : h.durationSec ? Math.min(100, (h.watchedSec / h.durationSec) * 100) : 0
                  return (
                    <div className="row-wrap" key={h.slug}>
                      <Link to={`/phim/${h.slug}/${h.ep}`} className="row">
                        <img src={h.thumb} alt="" loading="lazy" />
                        <div className="info">
                          <b>{title}</b>
                          <span className="meta">{meta(h)}</span>
                          <div className="thin"><i style={{ width: `${pct}%`, background: h.done ? '#6e6a7c' : 'var(--gold)' }} /></div>
                        </div>
                        <div className="side">
                          <span>{relativeDay(h.updatedAt, lang)}</span>
                          <b style={{ font: '600 12px var(--body)', color: h.done ? '#8e8a9c' : 'var(--gold)' }}>{h.done ? t('tagDone') : t('tagContinue')}</b>
                        </div>
                      </Link>
                      <button type="button" className="icon-btn" onClick={() => removeHistory(h.slug)} aria-label={t('removeFromHist', { name: title })}>
                        <CloseIcon size={14} />
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="empty">
                <b>{t('noHistTitle')}</b>
                <p>{t('noHistHint')}</p>
              </div>
            )}
          </section>
      </main>
    </div>
  )
}
