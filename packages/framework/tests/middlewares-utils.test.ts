import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { addVary, findHeader, settle, statusOf, withHeader, withoutHeader } from '../src/middlewares/utils'
import { testConfig, testContext } from './helpers'

afterEach(() => vi.restoreAllMocks())

describe('middleware utilities', () => {
  it('turns a thrown error into a response, generic in production, and reports it', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const ctx = testContext({ config: testConfig({ env: 'production' }) })
    const response = await settle(ctx, () => Promise.reject(new Error('pg: password authentication failed')))
    expect(response.status).toBe(500)
    expect(response.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal Server Error', details: null } })
    expect(String(write.mock.calls[0]?.[0])).toContain('pg: password authentication failed')
    expect((await settle(ctx, () => Promise.resolve(json('ok')))).body).toBe('ok')
    // Une HttpError est prévue : convertie, mais pas rapportée.
    await settle(ctx, () => Promise.reject(new HttpError(404, 'NOT_FOUND', 'no')))
    expect(write).toHaveBeenCalledOnce()
  })

  it('knows the status of an error', () => {
    expect(statusOf(new HttpError(401, 'UNAUTHORIZED', 'no'))).toBe(401)
    expect(statusOf(new Error('boom'))).toBe(500)
  })

  it('reads and replaces headers whatever their case', () => {
    const response = json('ok', 200, { 'X-Test': 'a', other: 'b' })
    expect(findHeader(response.headers, 'x-test')).toBe('a')
    expect(findHeader(response.headers, 'missing')).toBeUndefined()
    expect(withHeader(response, 'x-TEST', 'c').headers).toEqual({ other: 'b', 'x-test': 'c' })
    expect(withoutHeader(response, 'X-TEST').headers).toEqual({ other: 'b' })
    // La réponse d'origine n'est pas modifiée.
    expect(response.headers).toEqual({ 'X-Test': 'a', other: 'b' })
  })

  it('adds a Vary field once', () => {
    const once = addVary(json('ok'), 'Origin')
    expect(once.headers).toEqual({ vary: 'Origin' })
    expect(addVary(once, 'origin')).toBe(once)
    expect(addVary(once, 'Accept-Encoding').headers).toEqual({ vary: 'Origin, Accept-Encoding' })
    const star = json('ok', 200, { Vary: '*' })
    expect(addVary(star, 'Origin')).toBe(star)
  })
})
