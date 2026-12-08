import { beforeEach, describe, expect, it } from 'vitest'
import * as sh from './shelves'

beforeEach(() => { localStorage.clear(); sh.reload() })

describe('shelves store', () => {
  it('mặc định là hai hàng cũ', () => {
    expect(sh.getShelves().map((s) => s.id)).toEqual(['updated', 'cinema'])
  })

  it('đổi bộ lọc, thêm, xoá và nhớ qua lần tải lại', () => {
    sh.updateShelf('updated', { base: { kind: 'genre', slug: 'hanh-dong', label: 'Hành động' }, type: 'series' })
    sh.addShelf({ kind: 'country', slug: 'han-quoc', label: 'Hàn Quốc' }, 'single')
    sh.removeShelf('cinema')
    sh.reload()
    const s = sh.getShelves()
    expect(s.map((x) => x.id)).toHaveLength(2)
    expect(s[1]).toMatchObject({ base: { kind: 'country', slug: 'han-quoc' }, type: 'single' })
    expect(s[0]).toMatchObject({ base: { kind: 'genre', slug: 'hanh-dong' }, type: 'series' })
  })

  it('dữ liệu hỏng thì quay về mặc định', () => {
    localStorage.setItem('my-monitor:shelves', JSON.stringify([{ id: 1 }]))
    sh.reload()
    expect(sh.getShelves()).toEqual(sh.DEFAULT_SHELVES)
    localStorage.setItem('my-monitor:shelves', '{not json')
    sh.reload()
    expect(sh.getShelves()).toEqual(sh.DEFAULT_SHELVES)
  })
})
