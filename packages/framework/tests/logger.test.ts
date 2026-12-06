import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { logger, type LogEntry } from '../src/middlewares/logger'
import { testContext } from './helpers'

afterEach(() => vi.restoreAllMocks())

describe('logger', () => {
  it('logs duration, IP, URL, user agent, status and route name', async () => {
    const entries: LogEntry[] = []
    const log = logger({ write: (entry) => entries.push(entry) })
    const ctx = testContext({
      method: 'POST',
      path: '/v1/journeys',
      query: new URLSearchParams('page=2'),
      headers: { 'user-agent': 'vitest' },
      route: { method: 'POST', path: '/journeys', version: 'v1', name: 'journeys.store' },
      body: { password: 'secret' },
    })
    await log(ctx, () => Promise.resolve(json('ok', 201)))
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      method: 'POST',
      // La chaîne de requête (page=2) n'est pas journalisée : elle peut contenir un jeton.
      url: '/v1/journeys',
      status: 201,
      ip: '203.0.113.1',
      userAgent: 'vitest',
      route: 'journeys.store',
    })
    expect(entries[0]?.durationMs).toBeGreaterThanOrEqual(0)
    expect(JSON.stringify(entries)).not.toContain('secret')
  })

  it('logs failed requests with their status, and rethrows', async () => {
    const entries: LogEntry[] = []
    const log = logger({ write: (entry) => entries.push(entry) })
    const unnamed = testContext({ route: { method: 'GET', path: '/users/{id}', version: 'v2', name: undefined } })
    await expect(log(unnamed, () => Promise.reject(new HttpError(404, 'NOT_FOUND', 'no')))).rejects.toThrow('no')
    await expect(log(testContext(), () => Promise.reject(new Error('boom')))).rejects.toThrow('boom')
    expect(entries.map(({ status, route, url, userAgent }) => ({ status, route, url, userAgent }))).toEqual([
      { status: 404, route: 'v2 /users/{id}', url: '/', userAgent: '' },
      { status: 500, route: null, url: '/', userAgent: '' },
    ])
  })

  it('writes JSON lines on stdout by default, and can be disabled', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    await logger()(testContext(), () => Promise.resolve(json('ok')))
    expect(write).toHaveBeenCalledOnce()
    expect(JSON.parse(String(write.mock.calls[0]?.[0]))).toMatchObject({ status: 200, url: '/' })

    const disabled = logger({ enabled: false, write: () => expect.unreachable() })
    expect((await disabled(testContext(), () => Promise.resolve(json('ok')))).status).toBe(200)
  })
})
