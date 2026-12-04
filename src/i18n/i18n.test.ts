import { expect, it } from 'vitest'
import { vi } from './vi'

it('không có chuỗi rỗng', () => {
  for (const v of Object.values(vi)) expect(v.length).toBeGreaterThan(0)
})
