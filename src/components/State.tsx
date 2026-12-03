import { useT } from '../i18n'

/** Loading / lỗi dùng chung cho mọi truy vấn. */
export function QueryState({ loading, error, retry }: { loading: boolean; error: boolean; retry: () => void }) {
  const { t } = useT()
  if (loading) return <p className="muted" role="status">{t('loading')}</p>
  if (error) {
    return (
      <div className="empty">
        <p>{t('error')}</p>
        <button type="button" className="btn" onClick={retry}>{t('retry')}</button>
      </div>
    )
  }
  return null
}
