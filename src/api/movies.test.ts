import { describe, expect, it } from 'vitest'
import { listPaged, type Item, type Page } from './movies'

// 45 phim, API trả 20/trang → 3 trang
const all = Array.from({ length: 45 }, (_, i) => ({ slug: `m${i}` }) as Item)
const calls: number[] = []
const fetchPage = async (p: number): Promise<Page> => {
  calls.push(p)
  return { items: all.slice((p - 1) * 20, p * 20), pagination: { totalItems: 45, totalPages: 3, currentPage: p } }
}

describe('listPaged', () => {
  it('ghép đúng lát cắt qua ranh giới trang API', async () => {
    const r = await listPaged(fetchPage, 2, 15) // phim 15..29 → trang API 1 và 2
    expect(r.items.map((i) => i.slug)).toEqual(all.slice(15, 30).map((i) => i.slug))
    expect(r.pagination).toMatchObject({ totalItems: 45, totalPages: 3, currentPage: 2 })
  })
  it('không gọi vượt tổng số trang API', async () => {
    calls.length = 0
    const r = await listPaged(fetchPage, 1, 100)
    expect(r.items).toHaveLength(45)
    expect(calls.sort()).toEqual([1, 2, 3])
  })
})
