import { describe, expect, it } from 'vitest'
import { closePlayer, getPlayer, minimize, play, setCinema } from './player'

const p = { src: 'x', to: '/phim/a', track: {} as never }

describe('cinema', () => {
  it('ignores toggle when nothing plays', () => {
    closePlayer(); setCinema(true)
    expect(getPlayer().cinema).toBe(false)
  })
  it('resets on minimize and close', () => {
    play(p); setCinema(true)
    expect(getPlayer().cinema).toBe(true)
    minimize()
    expect(getPlayer().cinema).toBe(false)
    expect(getPlayer().mini).toBe(true)
    closePlayer(); play(p); setCinema(true); closePlayer()
    expect(getPlayer().cinema).toBe(false)
  })
})
