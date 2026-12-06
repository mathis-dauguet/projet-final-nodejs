import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { HttpError } from '../src/core/errors'
import { Kernel } from '../src/core/kernel'
import { json } from '../src/core/response'
import { bodyParser, mediaType, readBody } from '../src/middlewares/body-parser'
import { Route } from '../src/routing/router'
import { testConfig, testContext } from './helpers'

let kernel: Kernel | undefined
afterEach(async () => {
  await kernel?.stop()
  kernel = undefined
  Route.clear()
})

/** Démarre un kernel qui renvoie le corps lu, avec son type. */
const boot = async (limit = 64) => {
  Route.post('/echo', ({ body }) =>
    json({ type: Buffer.isBuffer(body) ? 'buffer' : typeof body, body: Buffer.isBuffer(body) ? body.toString() : body }),
  )
  kernel = new Kernel(testConfig(), { handleSignals: false, middlewares: [bodyParser({ limit })] })
  await kernel.start()
  const url = `http://127.0.0.1:${kernel.port}/echo`
  return (body: BodyInit | undefined, contentType?: string) =>
    fetch(url, { method: 'POST', body: body ?? null, headers: contentType === undefined ? {} : { 'content-type': contentType } })
}

describe('mediaType', () => {
  it('keeps only the lower-cased media type', () => {
    expect(mediaType('Application/JSON; charset=utf-8')).toBe('application/json')
    expect(mediaType(undefined)).toBe('')
  })
})

describe('bodyParser', () => {
  it('parses JSON, forms and text, and keeps other types as a Buffer', async () => {
    const post = await boot()
    expect(await (await post('{"title":"Lisbonne"}', 'application/json')).json()).toEqual({
      type: 'object',
      body: { title: 'Lisbonne' },
    })
    expect(await (await post('{"a":1}', 'application/vnd.api+json')).json()).toEqual({ type: 'object', body: { a: 1 } })
    expect(await (await post('a=1&b=2', 'application/x-www-form-urlencoded')).json()).toEqual({
      type: 'object',
      body: { a: '1', b: '2' },
    })
    expect(await (await post('hello', 'text/plain')).json()).toEqual({ type: 'string', body: 'hello' })
    expect(await (await post('raw', 'application/octet-stream')).json()).toEqual({ type: 'buffer', body: 'raw' })
  })

  it('leaves the body undefined without a body, with an empty JSON body, or for multipart', async () => {
    const post = await boot()
    expect(await (await post(undefined)).json()).toEqual({ type: 'undefined' })
    expect(await (await post('  ', 'application/json')).json()).toEqual({ type: 'undefined' })
    expect(await (await post('--x--', 'multipart/form-data; boundary=x')).json()).toEqual({ type: 'undefined' })
  })

  it('answers 400 on invalid JSON', async () => {
    const post = await boot()
    const response = await post('{oops', 'application/json')
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON', details: null },
    })
  })

  it('answers 413 when the announced size is too large, without reading', async () => {
    const post = await boot(4)
    const response = await post('too long', 'text/plain')
    expect(response.status).toBe(413)
    expect((await response.json()).error).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds 4 bytes',
      details: { limit: 4 },
    })
  })

  it('answers 413 on a streamed body that grows past the limit', async () => {
    const ctx = testContext({ headers: { 'transfer-encoding': 'chunked', 'content-type': 'text/plain' } })
    const pending = bodyParser({ limit: 4 })(ctx, () => Promise.resolve(json('unreachable')))
    ctx.req.emit('data', Buffer.from('abc'))
    ctx.req.emit('data', Buffer.from('def'))
    ctx.req.emit('data', Buffer.from('ghi'))
    ctx.req.emit('end')
    await expect(pending).rejects.toThrow(HttpError)
    await expect(pending).rejects.toMatchObject({ status: 413, headers: { connection: 'close' } })
  })
})

describe('readBody', () => {
  it('rejects when the request stream fails', async () => {
    const req = new IncomingMessage(new Socket())
    const pending = readBody(req, 10)
    req.emit('error', new Error('socket hang up'))
    await expect(pending).rejects.toThrow('socket hang up')
  })
})
