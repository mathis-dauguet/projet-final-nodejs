import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../src/core/errors'
import { json } from '../src/core/response'
import { errorHandler } from '../src/middlewares/error-handler'
import { testConfig, testContext } from './helpers'

afterEach(() => vi.restoreAllMocks())

describe('errorHandler', () => {
  it('passes successful responses through', async () => {
    expect((await errorHandler()(testContext(), () => Promise.resolve(json('ok')))).body).toBe('ok')
  })

  it('converts expected errors without reporting them', async () => {
    const report = vi.fn()
    const response = await errorHandler({ report })(testContext(), () =>
      Promise.reject(new HttpError(422, 'VALIDATION_FAILED', 'Invalid body', { title: 'required' })),
    )
    expect(response.status).toBe(422)
    expect(response.body).toEqual({ error: { code: 'VALIDATION_FAILED', message: 'Invalid body', details: { title: 'required' } } })
    expect(report).not.toHaveBeenCalled()
  })

  it('reports internal errors but hides them from the client in production', async () => {
    const report = vi.fn()
    const ctx = testContext({ config: testConfig({ env: 'production' }) })
    const error = new Error('relation "users" does not exist')
    const response = await errorHandler({ report })(ctx, () => Promise.reject(error))
    expect(report).toHaveBeenCalledWith(error, ctx)
    expect(response.status).toBe(500)
    expect(JSON.stringify(response.body)).not.toContain('relation')
  })

  it('writes the stack trace on stderr by default', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    await errorHandler()(testContext({ method: 'POST', path: '/x' }), () => Promise.reject(new Error('boom')))
    const noStack = new Error('no stack')
    delete noStack.stack
    await errorHandler()(testContext(), () => Promise.reject(noStack))
    await errorHandler()(testContext(), () => Promise.reject('plain string'))
    const lines = write.mock.calls.map((call) => String(call[0]))
    expect(lines[0]).toMatch(/^\[error\] POST \/x\nError: boom\n {4}at /)
    expect(lines[1]).toBe('[error] GET /\nError: no stack\n')
    expect(lines[2]).toBe('[error] GET /\nplain string\n')
  })
})
