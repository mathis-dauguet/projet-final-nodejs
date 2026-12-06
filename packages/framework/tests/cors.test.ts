import { describe, expect, it } from 'vitest'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { cors } from '../src/middlewares/cors'
import { testContext } from './helpers'

const next = () => Promise.resolve(json('ok'))
const allowed = cors({ enabled: true, origins: ['https://app.example'] })

describe('cors', () => {
  it('does nothing when disabled', async () => {
    const response = json('ok')
    const disabled = cors({ enabled: false, origins: [] })
    expect(await disabled(testContext({ headers: { origin: 'https://evil.example' } }), () => Promise.resolve(response))).toBe(response)
  })

  it('only adds Vary: Origin without an Origin header, or from the same host', async () => {
    for (const headers of [{}, { origin: 'https://api.example', host: 'api.example' }]) {
      const response = await allowed(testContext({ headers }), next)
      expect(response.body).toBe('ok')
      expect(response.headers).toEqual({ vary: 'Origin' })
    }
  })

  it('treats a null, malformed or foreign origin as cross-origin', async () => {
    for (const headers of [
      { origin: 'null', host: 'api.example' },
      { origin: 'https://api.example' },
      { origin: 'https://evil.example', host: 'api.example' },
    ]) {
      await expect(allowed(testContext({ headers }), next)).rejects.toMatchObject({ status: 403 })
    }
  })

  it('refuses an unknown origin explicitly', async () => {
    const ctx = testContext({ headers: { origin: 'https://evil.example' } })
    await expect(allowed(ctx, next)).rejects.toThrow(HttpError)
    await expect(allowed(ctx, next)).rejects.toMatchObject({ status: 403, code: 'CORS_ORIGIN_DENIED' })
  })

  it('adds the CORS headers to allowed responses, errors included', async () => {
    const ctx = testContext({ headers: { origin: 'https://app.example' } })
    expect((await allowed(ctx, next)).headers).toEqual({
      'access-control-expose-headers': 'Retry-After',
      'access-control-allow-origin': 'https://app.example',
      vary: 'Origin',
    })
    const error = await allowed(ctx, () => Promise.reject(new HttpError(401, 'UNAUTHORIZED', 'no')))
    expect(error.status).toBe(401)
    expect(error.headers['access-control-allow-origin']).toBe('https://app.example')
  })

  it('answers a preflight directly with 204', async () => {
    const ctx = testContext({
      method: 'OPTIONS',
      headers: { origin: 'https://app.example', 'access-control-request-method': 'POST' },
    })
    const response = await allowed(ctx, () => expect.unreachable())
    expect(response.status).toBe(204)
    expect(response.headers).toEqual({
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
      'access-control-allow-headers': 'Content-Type, Authorization',
      'access-control-max-age': '600',
      'access-control-allow-origin': 'https://app.example',
      vary: 'Origin',
    })
  })

  it('accepts every origin with "*", and custom lists', async () => {
    const custom = cors({
      enabled: true,
      origins: ['*'],
      methods: ['GET'],
      allowedHeaders: ['X-Token'],
      exposedHeaders: ['X-Total'],
      maxAge: 60,
    })
    const preflight = await custom(
      testContext({ method: 'OPTIONS', headers: { origin: 'https://any.example', 'access-control-request-method': 'GET' } }),
      next,
    )
    expect(preflight.headers).toMatchObject({
      'access-control-allow-methods': 'GET',
      'access-control-allow-headers': 'X-Token',
      'access-control-max-age': '60',
      'access-control-allow-origin': 'https://any.example',
    })
    // Une requête OPTIONS sans Access-Control-Request-Method n'est pas un preflight.
    const options = await custom(testContext({ method: 'OPTIONS', headers: { origin: 'https://any.example' } }), next)
    expect(options.body).toBe('ok')
    expect(options.headers['access-control-expose-headers']).toBe('X-Total')
  })
})
