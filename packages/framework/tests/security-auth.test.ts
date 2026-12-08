import { describe, expect, it } from 'vitest'
import { compose } from '../src/core/pipeline'
import { json } from '../src/core/response'
import type { Context } from '../src/core/types'
import { errorHandler } from '../src/middlewares/error-handler'
import { authenticate, currentUser, findCurrentUser, requireRole } from '../src/security/auth'
import { signToken } from '../src/security/jwt'
import { testConfig, testContext } from './helpers'

const options = testConfig().jwt
const bearer = (id: number, role: string) => ({ authorization: `Bearer ${signToken({ id, role }, options)}` })
const next = () => Promise.resolve(json('ok'))

describe('authenticate', () => {
  it('stores the user of a valid token, then continues', async () => {
    const ctx = testContext({ headers: bearer(3, 'user') })
    expect((await authenticate(options)(ctx, next)).body).toBe('ok')
    expect(currentUser(ctx)).toEqual({ id: 3, role: 'user' })
  })

  it('accepts the scheme name in any case', async () => {
    const token = signToken({ id: 3, role: 'user' }, options)
    const ctx = testContext({ headers: { authorization: `bearer ${token}` } })
    await authenticate(options)(ctx, next)
    expect(findCurrentUser(ctx)).toEqual({ id: 3, role: 'user' })
  })

  it('answers 401 UNAUTHENTICATED without a token', async () => {
    await expect(async () => authenticate(options)(testContext(), next)).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
      headers: { 'www-authenticate': 'Bearer' },
    })
  })

  it('answers 401 TOKEN_INVALID for another scheme or a malformed header', async () => {
    for (const authorization of ['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer a b', 'Bearer not-a-token']) {
      const ctx = testContext({ headers: { authorization } })
      await expect(async () => authenticate(options)(ctx, next)).rejects.toMatchObject({
        status: 401,
        code: 'TOKEN_INVALID',
      })
    }
  })

  describe('optional', () => {
    const optional = authenticate(options, { optional: true })

    it('lets an anonymous request through', async () => {
      const ctx = testContext()
      expect((await optional(ctx, next)).body).toBe('ok')
      expect(findCurrentUser(ctx)).toBeUndefined()
    })

    it('still refuses an invalid token', async () => {
      const ctx = testContext({ headers: { authorization: 'Bearer not-a-token' } })
      await expect(async () => optional(ctx, next)).rejects.toMatchObject({ status: 401, code: 'TOKEN_INVALID' })
    })

    it('stores the user of a valid token', async () => {
      const ctx = testContext({ headers: bearer(5, 'admin') })
      await optional(ctx, next)
      expect(findCurrentUser(ctx)).toEqual({ id: 5, role: 'admin' })
    })
  })
})

describe('currentUser', () => {
  it('answers 401 when no user was authenticated', () => {
    expect(() => currentUser(testContext())).toThrow(expect.objectContaining({ status: 401, code: 'UNAUTHENTICATED' }))
  })

  it('ignores anything in ctx.state that is not a user', () => {
    for (const user of ['admin', { id: '1', role: 'admin' }, { id: 1 }, { id: -1, role: 'admin' }]) {
      expect(findCurrentUser(testContext({ state: { user } }))).toBeUndefined()
    }
  })
})

describe('requireRole', () => {
  it('lets an allowed role through', async () => {
    const ctx = testContext({ state: { user: { id: 1, role: 'editor' } } })
    expect((await requireRole('admin', 'editor')(ctx, next)).body).toBe('ok')
  })

  it('answers 403 FORBIDDEN when the role is not enough', async () => {
    const ctx = testContext({ state: { user: { id: 1, role: 'user' } } })
    await expect(async () => requireRole('admin')(ctx, next)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    })
  })

  it('answers 401 when nobody is authenticated', async () => {
    await expect(async () => requireRole('admin')(testContext(), next)).rejects.toMatchObject({ status: 401 })
  })
})

describe('in the pipeline: 401 versus 403', () => {
  // Même chaîne qu'une route d'administration : erreurs, authentification, rôle, contrôleur.
  const handler = (ctx: Context) => json({ id: currentUser(ctx).id })
  const admin = compose([errorHandler(), authenticate(options), requireRole('admin')], handler)
  const call = (headers: Context['headers']) => admin(testContext({ headers }))

  it('answers 401 without a token, in the unique error format', async () => {
    const response = await call({})
    expect(response.status).toBe(401)
    expect(response.headers['www-authenticate']).toBe('Bearer')
    expect(response.body).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', details: null },
    })
  })

  it('answers 401 with an invalid token', async () => {
    const response = await call({ authorization: 'Bearer forged.token.value' })
    expect(response.status).toBe(401)
    expect(response.body).toMatchObject({ error: { code: 'TOKEN_INVALID' } })
  })

  it('answers 403 with a valid token and an insufficient role', async () => {
    const response = await call(bearer(2, 'user'))
    expect(response.status).toBe(403)
    expect(response.body).toEqual({ error: { code: 'FORBIDDEN', message: 'Insufficient role', details: null } })
  })

  it('reaches the controller with a valid token and the right role', async () => {
    const response = await call(bearer(9, 'admin'))
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ id: 9 })
  })

  it('never reaches the controller when refused', async () => {
    let reached = false
    const guarded = compose([errorHandler(), authenticate(options)], () => {
      reached = true
      return json('secret')
    })
    expect((await guarded(testContext())).status).toBe(401)
    expect(reached).toBe(false)
  })
})
