import { useState } from 'react'
import { Link } from 'react-router-dom'
import Header from '../components/Header'
import PosterCard from '../components/PosterCard'
import { CloseIcon } from '../components/Icons'
import { formatClock, kindKey, relativeDay, titles, useT } from '../i18n'
import { useBoot } from '../hooks/useBoot'
import { useLingerList } from '../hooks/useLingerList'
import { clearDone, clearHistory, removeHistory, removeSaved, unwatched, useLibrary, type Hist } from '../store/library'

export default function Profile() {
  const { t } = useT()
  const lib = useLibrary()
  const { history } = lib
  const saved = unwatched(lib)
  const boot = useBoot(900) // dữ liệu lấy từ localStorage nên có ngay: skeleton chỉ lướt qua một nhịp ngắn, không chờ chạy hết
  const savedList = useLingerList(saved, 340, (m) => m.slug)
  const histList = useLingerList(history, 340, (h) => h.slug)
  const hasHist = histList.length > 0 // chưa xem gì thì ẩn cả cột "Đã coi" (và tab của nó ở mobile)
  const [tab, setTab] = useState<'saved' | 'hist'>('saved') // chỉ dùng ở mobile: hai cột xếp thành hai tab

  const meta = (h: Hist) => {
    if (h.done) return `${t(kindKey(h.type))} · ${t('histDone')}`
    const time = formatClock(h.watchedSec)
    if (h.type === 'single') return t('histSingle', { t: time })
    return h.epTotal ? t('histEp', { ep: h.epName, total: h.epTotal, t: time }) : t('histEpNoTotal', { ep: h.epName, t: time })
  }

  return (
    <div className={`fit-page${boot ? ' booting' : ''}`}>
      <Header logo={false} center={<div className="header-title"><h1 className="h2 ttl" aria-label={t('mineTitle')}>{[...t('mineTitle')].map((c, i) => <span key={i} className="ltr" aria-hidden="true" style={{ ['--i' as string]: i }}>{c}</span>)}<i className="ttl-line" aria-hidden="true" /></h1><span className="muted">{t('mineSub')}</span></div>} />
      <div className="page-title boot-in"> {/* chỉ mobile: ở desktop tiêu đề nằm trên header */}
        <div className="section-title"><div className="h2" style={{ fontSize: 'clamp(28px, 5vh, 40px)' }}>{t('mineTitle')}</div></div>
      </div>

      {hasHist && <div className="mine-tabs" role="tablist">
        {([['saved', t('savedTitle')], ['hist', t('watchedTitle')]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>}

      <main className={`mine t-${hasHist ? tab : 'saved'}${hasHist ? '' : ' solo'}`}>
          <section className="boot-in">
            <div className="section-title">
              <h2 className="h2">{t('savedTitle')}</h2>
              {saved.length > 0 && <span className="count">{t(saved.length === 1 ? 'nMovies1' : 'nMovies', { n: saved.length })}</span>}
            </div>
            {savedList.length ? (
              <div className="grid scroll-y">
                {savedList.map(({ item: m, leaving }) => (
                  <PosterCard key={m.slug} leaving={leaving} to={`/phim/${m.slug}`} thumb={m.thumb} name={m.name} origin={m.origin}
                    sub={t(kindKey(m.type))} onRemove={() => removeSaved(m.slug)}
                    removeLabel={t('removeFromList', { name: titles(m).main })} />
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

          {hasHist && <section className="boot-in">
            <div className="section-head">
              <h2 className="h2">{t('watchedTitle')}</h2>
              <div className="row-gap" style={{ gap: 8 }}>
                {history.some((h) => h.done) && <button type="button" className="btn small on" onClick={clearDone}>{t('clearDone')}</button>}
                {history.length > 0 && <button type="button" className="btn small danger" onClick={clearHistory}>{t('clearAll')}</button>}
              </div>
            </div>
            {(
              <div className="rows scroll-y">
                {histList.map(({ item: h, leaving }) => {
                  const title = titles(h).main
                  const pct = h.done ? 100 : h.durationSec ? Math.min(100, (h.watchedSec / h.durationSec) * 100) : 0
                  return (
                    <div className={`row-collapse${leaving ? ' leaving' : ''}`} key={h.slug}><div className="row-wrap">
                      <Link to={`/phim/${h.slug}/${h.ep}`} className="row">
                        <img src={h.thumb} alt="" loading="lazy" />
                        <div className="info">
                          <b>{title}</b>
                          <span className="meta">{meta(h)}</span>
                          <div className="thin"><i style={{ width: `${pct}%`, background: h.done ? '#6e6a7c' : 'var(--gold)' }} /></div>
                        </div>
                        <div className="side">
                          <span>{relativeDay(h.updatedAt)}</span>
                          <b style={{ font: '600 12px var(--body)', color: h.done ? '#8e8a9c' : 'var(--gold)' }}>{h.done ? t('tagDone') : t('tagContinue')}</b>
                        </div>
                      </Link>
                      <button type="button" className="icon-btn" onClick={() => removeHistory(h.slug)} aria-label={t('removeFromHist', { name: title })}>
                        <CloseIcon size={14} />
                      </button>
                    </div></div>
                  )
                })}
              </div>
            )}
          </section>}

          <div className="mine-skel" aria-hidden="true">
            <div className="sk-col">
              <i className="sk-bar sk-h" />
              <div className="grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="card skel" style={{ '--d': `${i * 220}ms` } as React.CSSProperties}><div className="frame" /><i /><i /></div>)}</div>
            </div>
            <div className="sk-col">
              <i className="sk-bar sk-h" style={{ width: 140 }} />
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="sk-row"><div className="frame" style={{ '--d': `${i * 260}ms` } as React.CSSProperties} /><div><i /><i /><i className="sk-thin" /></div></div>
              ))}
            </div>
          </div>
      </main>
    </div>
  )
}
