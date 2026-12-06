import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { metrics } from '../src/middlewares/metrics'
import { testContext } from './helpers'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('metrics', () => {
  it('starts empty', () => {
    expect(metrics().snapshot()).toEqual({
      startedAt: '2026-01-01T00:00:00.000Z',
      uptimeSeconds: 0,
      requests: 0,
      inFlight: 0,
      byStatus: {},
      compressed: 0,
      durationMs: { avg: 0, max: 0 },
      routes: {},
    })
  })

  it('counts requests by status and by route, compressed responses and errors', async () => {
    const collect = metrics()
    const named = testContext({ route: { method: 'GET', path: '/journeys', version: 'v1', name: 'journeys.index' } })
    const unnamed = testContext({ route: { method: 'GET', path: '/x', version: 'v2', name: undefined } })
    await collect(named, () => Promise.resolve(json('ok', 200, { 'content-encoding': 'br' })))
    await collect(named, () => Promise.resolve(json('ok')))
    await collect(unnamed, () => Promise.resolve(json('ok')))
    await expect(collect(testContext(), () => Promise.reject(new HttpError(429, 'TOO_MANY_REQUESTS', 'slow')))).rejects.toThrow()
    await expect(collect(testContext(), () => Promise.reject(new Error('boom')))).rejects.toThrow()

    vi.advanceTimersByTime(5_000)
    const snapshot = collect.snapshot()
    expect(snapshot).toMatchObject({
      uptimeSeconds: 5,
      requests: 5,
      inFlight: 0,
      byStatus: { '200': 3, '429': 1, '500': 1 },
      compressed: 1,
    })
    expect(Object.keys(snapshot.routes)).toEqual(['journeys.index', 'v2 /x'])
    expect(snapshot.routes['journeys.index']?.count).toBe(2)
    expect(snapshot.durationMs.max).toBeGreaterThanOrEqual(snapshot.durationMs.avg)

    collect.reset()
    expect(collect.snapshot().requests).toBe(0)
  })

  it('counts requests in flight', async () => {
    const collect = metrics()
    let release = (): void => {}
    const pending = collect(testContext(), () => new Promise((resolve) => (release = () => resolve(json('ok')))))
    expect(collect.snapshot().inFlight).toBe(1)
    release()
    await pending
    expect(collect.snapshot().inFlight).toBe(0)
  })
})
