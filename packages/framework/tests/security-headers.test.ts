import { describe, expect, it } from 'vitest'
import { defaultSecurityHeaders } from '../src/core/config'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { securityHeaders } from '../src/middlewares/security-headers'
import { testContext } from './helpers'

describe('securityHeaders', () => {
  it('adds the configured headers to every response, errors included', async () => {
    const secure = securityHeaders(defaultSecurityHeaders)
    expect((await secure(testContext(), () => Promise.resolve(json('ok')))).headers).toEqual(defaultSecurityHeaders)
    const error = await secure(testContext(), () => Promise.reject(new HttpError(404, 'NOT_FOUND', 'no')))
    expect(error.status).toBe(404)
    expect(error.headers).toEqual(defaultSecurityHeaders)
  })

  it('keeps a header already set by the controller', async () => {
    const secure = securityHeaders({ 'x-frame-options': 'DENY', 'x-extra': '1' })
    const response = await secure(testContext(), () => Promise.resolve(json('ok', 200, { 'X-Frame-Options': 'SAMEORIGIN' })))
    expect(response.headers).toEqual({ 'X-Frame-Options': 'SAMEORIGIN', 'x-extra': '1' })
  })
})
