import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { rateLimit } from '../src/middlewares/rate-limit'
import { testContext } from './helpers'

const next = () => Promise.resolve(json('ok'))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
})
afterEach(() => vi.useRealTimers())

describe('rateLimit', () => {
  it('answers 429 with Retry-After once the limit is reached, per IP', async () => {
    const limiter = rateLimit({ max: 2, windowMs: 10_000 })
    const ctx = testContext({ ip: '1.1.1.1' })
    expect((await limiter(ctx, next)).status).toBe(200)
    vi.advanceTimersByTime(3_000)
    expect((await limiter(ctx, next)).status).toBe(200)

    vi.advanceTimersByTime(1_500)
    try {
      await limiter(ctx, next)
      expect.unreachable()
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      if (err instanceof HttpError) {
        expect(err.status).toBe(429)
        expect(err.code).toBe('TOO_MANY_REQUESTS')
        // La première requête (t=0) sort de la fenêtre à t=10 s ; on est à t=4,5 s.
        expect(err.headers).toEqual({ 'retry-after': '6' })
      }
    }

    // Une autre IP a son propre compteur.
    expect((await limiter(testContext({ ip: '2.2.2.2' }), next)).status).toBe(200)
    limiter.reset()
  })

  it('slides the window: the oldest request frees a slot when it expires', async () => {
    const limiter = rateLimit({ max: 2, windowMs: 1_000 })
    const ctx = testContext()
    await limiter(ctx, next)
    vi.advanceTimersByTime(600)
    await limiter(ctx, next)
    expect(() => limiter(ctx, next)).toThrow(HttpError)

    // À t=1000 la première requête expire, mais pas la seconde (t=600).
    vi.advanceTimersByTime(400)
    expect((await limiter(ctx, next)).status).toBe(200)
    expect(() => limiter(ctx, next)).toThrow(HttpError)
    limiter.reset()
  })

  it('never answers Retry-After: 0', () => {
    const limiter = rateLimit({ max: 1, windowMs: 1 })
    const ctx = testContext()
    void limiter(ctx, next)
    try {
      void limiter(ctx, next)
      expect.unreachable()
    } catch (err) {
      expect(err instanceof HttpError && err.headers['retry-after']).toBe('1')
    }
    limiter.reset()
  })

  it('forgets a client and leaves no timer once its window has expired', async () => {
    const limiter = rateLimit({ max: 5, windowMs: 1_000 })
    await limiter(testContext({ ip: 'a' }), next)
    vi.advanceTimersByTime(500)
    await limiter(testContext({ ip: 'a' }), next)
    await limiter(testContext({ ip: 'b' }), next)
    expect(limiter.trackedClients()).toBe(2)
    expect(vi.getTimerCount()).toBe(2)

    vi.advanceTimersByTime(500)
    expect(limiter.trackedClients()).toBe(2)
    expect(vi.getTimerCount()).toBe(2)

    vi.advanceTimersByTime(500)
    expect(limiter.trackedClients()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('refuses a window that a timer cannot represent', () => {
    for (const windowMs of [0, 1.5, 2 ** 31]) expect(() => rateLimit({ max: 1, windowMs })).toThrow(RangeError)
    expect(() => rateLimit({ max: 1, windowMs: 2 ** 31 - 1 })).not.toThrow()
  })

  it('releases its timers on close (called by the kernel on stop)', async () => {
    const limiter = rateLimit({ max: 5, windowMs: 60_000 })
    await limiter(testContext(), next)
    expect(vi.getTimerCount()).toBe(1)
    limiter.close()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cancels every timer on reset, and accepts a custom key', async () => {
    const limiter = rateLimit({ max: 1, windowMs: 60_000, key: (ctx) => ctx.path })
    await limiter(testContext({ path: '/a', ip: 'x' }), next)
    expect(() => limiter(testContext({ path: '/a', ip: 'y' }), next)).toThrow(HttpError)
    expect(vi.getTimerCount()).toBe(1)
    limiter.reset()
    expect(vi.getTimerCount()).toBe(0)
    expect(limiter.trackedClients()).toBe(0)
  })
})
