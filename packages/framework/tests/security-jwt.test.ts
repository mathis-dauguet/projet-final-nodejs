import jwt from 'jsonwebtoken'
import { describe, expect, it } from 'vitest'
import { HttpError } from '../src/core/errors'
import { signToken, verifyToken } from '../src/security/jwt'
import { testConfig } from './helpers'

const options = testConfig().jwt
const now = () => Math.floor(Date.now() / 1000)
const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** Vérifie qu'un jeton est refusé avec le bon code, en 401, avec l'en-tête WWW-Authenticate. */
const expectRefused = (token: string, code: string) => {
  try {
    verifyToken(token, options)
    expect.unreachable()
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({
      status: 401,
      code,
      headers: { 'www-authenticate': 'Bearer error="invalid_token"' },
    })
  }
}

describe('signToken', () => {
  it('signs the id (as sub) and the role, with HS256 and the configured lifetime', () => {
    const token = signToken({ id: 42, role: 'admin' }, options)
    const header = jwt.decode(token, { complete: true })?.header
    expect(header).toMatchObject({ alg: 'HS256', typ: 'JWT' })
    const payload = jwt.decode(token, { json: true })
    expect(payload).toMatchObject({ sub: '42', role: 'admin' })
    expect((payload?.exp ?? 0) - (payload?.iat ?? 0)).toBe(options.expiresIn)
  })
})

describe('verifyToken', () => {
  it('returns the user of a valid token', () => {
    expect(verifyToken(signToken({ id: 7, role: 'user' }, options), options)).toEqual({ id: 7, role: 'user' })
  })

  it('refuses an expired token with TOKEN_EXPIRED', () => {
    const token = jwt.sign({ role: 'user', iat: now() - 7200 }, options.secret, {
      algorithm: 'HS256',
      expiresIn: 3600,
      subject: '7',
    })
    expectRefused(token, 'TOKEN_EXPIRED')
  })

  it('refuses a token signed with another secret', () => {
    const other = { ...options, secret: 'x'.repeat(32) }
    expectRefused(signToken({ id: 7, role: 'user' }, other), 'TOKEN_INVALID')
  })

  it('refuses a token whose payload was modified after signing', () => {
    const [header, , signature] = signToken({ id: 7, role: 'user' }, options).split('.')
    const forged = base64url({ sub: '7', role: 'admin', iat: now(), exp: now() + 3600 })
    expectRefused(`${header}.${forged}.${signature}`, 'TOKEN_INVALID')
  })

  it('refuses an unsigned token (alg: none)', () => {
    const header = base64url({ alg: 'none', typ: 'JWT' })
    const payload = base64url({ sub: '7', role: 'admin', iat: now(), exp: now() + 3600 })
    expectRefused(`${header}.${payload}.`, 'TOKEN_INVALID')
  })

  it('refuses another algorithm, even with the right secret', () => {
    const token = jwt.sign({ role: 'user' }, options.secret, { algorithm: 'HS512', subject: '7', expiresIn: 60 })
    expectRefused(token, 'TOKEN_INVALID')
  })

  it('refuses a malformed token', () => {
    for (const token of ['', 'abc', 'a.b.c', 'a.b']) expectRefused(token, 'TOKEN_INVALID')
  })

  it('refuses a correctly signed token with an unexpected content', () => {
    const sign = (payload: string | object) => jwt.sign(payload, options.secret, { algorithm: 'HS256' })
    for (const payload of [
      'just a string',
      { role: 'user' },
      { sub: 'abc', role: 'user' },
      { sub: '0', role: 'user' },
      { sub: '7.5', role: 'user' },
      { sub: '7' },
      { sub: '7', role: '' },
      { sub: 7, role: 'user' },
    ]) {
      expectRefused(sign(payload), 'TOKEN_INVALID')
    }
  })
})
