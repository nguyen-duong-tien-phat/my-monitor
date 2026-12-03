import { expect, it } from 'vitest'
import { en } from './en'
import { vi } from './vi'

it('vi và en có cùng bộ khoá, không có chuỗi rỗng', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort())
  for (const d of [vi, en]) for (const v of Object.values(d)) expect(v.length).toBeGreaterThan(0)
})

it('cùng biến {x} ở hai ngôn ngữ', () => {
  const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
  for (const k of Object.keys(vi) as (keyof typeof vi)[]) expect(vars(en[k]), k).toBe(vars(vi[k]))
})
