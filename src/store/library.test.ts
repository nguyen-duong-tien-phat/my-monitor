import { beforeEach, describe, expect, it } from 'vitest'
import * as lib from './library'

const e = (slug: string): lib.Entry => ({ slug, name: slug, origin: slug, thumb: '', backdrop: '', type: 'series' })
const h = (slug: string, p: Partial<lib.Hist> = {}): Omit<lib.Hist, 'updatedAt'> => ({
  ...e(slug), ep: 'tap-1', epName: '1', epTotal: 10, watchedSec: 0, durationSec: 2700, done: false, ...p,
})

beforeEach(() => { localStorage.clear(); lib.reload() })

describe('library store', () => {
  it('toggleSaved thêm rồi bỏ', () => {
    lib.toggleSaved(e('a'))
    expect(lib.getState().saved.map((x) => x.slug)).toEqual(['a'])
    lib.toggleSaved(e('a'))
    expect(lib.getState().saved).toEqual([])
  })

  it('upsertHistory không trùng, phim mới xem nằm đầu', () => {
    lib.upsertHistory(h('a'))
    lib.upsertHistory(h('b'))
    lib.upsertHistory(h('a', { watchedSec: 60 }))
    const hs = lib.getState().history
    expect(hs.map((x) => x.slug)).toEqual(['a', 'b'])
    expect(hs[0].watchedSec).toBe(60)
  })

  it('unwatched bỏ phim đã/đang xem khỏi danh sách lưu', () => {
    lib.toggleSaved(e('a'))
    lib.toggleSaved(e('b'))
    lib.upsertHistory(h('a'))
    expect(lib.unwatched(lib.getState()).map((x) => x.slug)).toEqual(['b'])
    lib.removeHistory('a')
    expect(lib.unwatched(lib.getState())).toHaveLength(2)
  })

  it('clearDone chỉ xoá phim đã xong', () => {
    lib.upsertHistory(h('a', { done: true }))
    lib.upsertHistory(h('b'))
    lib.clearDone()
    expect(lib.getState().history.map((x) => x.slug)).toEqual(['b'])
  })

  it('recent bỏ trùng, tối đa 8, bỏ qua rỗng', () => {
    lib.addRecent({})
    for (let i = 0; i < 10; i++) lib.addRecent({ keyword: `k${i}` })
    lib.addRecent({ keyword: 'k5' })
    const r = lib.getState().recent
    expect(r).toHaveLength(8)
    expect(r[0].keyword).toBe('k5')
    expect(r.filter((x) => x.keyword === 'k5')).toHaveLength(1)
  })

  it('removeRecent / clearRecent', () => {
    lib.addRecent({ keyword: 'a' })
    lib.addRecent({ keyword: 'b' })
    lib.removeRecent(0)
    expect(lib.getState().recent.map((x) => x.keyword)).toEqual(['a'])
    lib.clearRecent()
    expect(lib.getState().recent).toEqual([])
  })

  it('lưu vào localStorage và đọc lại được; JSON hỏng thì về rỗng', () => {
    lib.toggleSaved(e('a'))
    lib.reload()
    expect(lib.getState().saved).toHaveLength(1)
    localStorage.setItem(lib.KEY, '{hỏng')
    lib.reload()
    expect(lib.getState().saved).toEqual([])
  })
})
