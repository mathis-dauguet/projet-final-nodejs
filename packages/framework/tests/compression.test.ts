import { Readable } from 'node:stream'
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { HttpError } from '../src/core/errors'
import { Kernel } from '../src/core/kernel'
import { json, noContent, respond, text } from '../src/core/response'
import type { HttpResponse } from '../src/core/types'
import { compression, negotiateEncoding } from '../src/middlewares/compression'
import { Route } from '../src/routing/router'
import { testConfig, testContext } from './helpers'

const big = 'voyage '.repeat(500)
const compress = compression({ threshold: 1024 })
const run = (acceptEncoding: string | undefined, response: HttpResponse) =>
  compress(testContext({ headers: acceptEncoding === undefined ? {} : { 'accept-encoding': acceptEncoding } }), () =>
    Promise.resolve(response),
  )

describe('negotiateEncoding', () => {
  it('prefers br, then gzip, then deflate at equal weight', () => {
    expect(negotiateEncoding('gzip, deflate, br')).toBe('br')
    expect(negotiateEncoding('deflate, gzip')).toBe('gzip')
    expect(negotiateEncoding('deflate')).toBe('deflate')
  })

  it('follows q weights, wildcards and refusals', () => {
    expect(negotiateEncoding('br;q=0.5, gzip;q=0.8')).toBe('gzip')
    expect(negotiateEncoding('br;q=0, *')).toBe('gzip')
    expect(negotiateEncoding('*;q=0.1, deflate; Q=1')).toBe('deflate')
    expect(negotiateEncoding('gzip;level=9')).toBe('gzip')
    expect(negotiateEncoding('gzip;q=abc')).toBeUndefined()
    expect(negotiateEncoding('identity, , ;q=1')).toBeUndefined()
    expect(negotiateEncoding('')).toBeUndefined()
    expect(negotiateEncoding(undefined)).toBeUndefined()
  })
})

describe('compression', () => {
  it('compresses with the negotiated encoding above the threshold', async () => {
    const br = await run('br', json({ big }))
    expect(br.headers).toEqual({ vary: 'Accept-Encoding', 'content-encoding': 'br' })
    expect(JSON.parse(brotliDecompressSync(br.body as Buffer).toString())).toEqual({ big })

    const gzip = await run('gzip', text(big))
    expect(gunzipSync(gzip.body as Buffer).toString()).toBe(big)
    expect(gzip.format).toBe('text')

    const deflate = await run('deflate', respond('json', Buffer.from(big)))
    expect(inflateSync(deflate.body as Buffer).toString()).toBe(big)
  })

  it('leaves small, empty, streamed or already encoded responses alone, but always sets Vary', async () => {
    const cases: HttpResponse[] = [
      json('small'),
      noContent(),
      respond('json', undefined, 200),
      { ...json(big), status: 304 },
      respond('json', Readable.from([big])),
      json(big, 200, { 'Content-Encoding': 'gzip' }),
    ]
    for (const response of cases) {
      const result = await run('gzip', response)
      expect(result.body).toBe(response.body)
      expect(result.headers.vary).toBe('Accept-Encoding')
    }
    expect((await run(undefined, json(big))).body).toEqual(big)
  })

  it('drops Content-Length and weakens the ETag of a compressed body', async () => {
    const strong = await run('gzip', json(big, 200, { 'Content-Length': '3502', ETag: '"abc"' }))
    expect(strong.headers).toEqual({ vary: 'Accept-Encoding', 'content-encoding': 'gzip', etag: 'W/"abc"' })
    const weak = await run('gzip', json(big, 200, { etag: 'W/"abc"' }))
    expect(weak.headers.etag).toBe('W/"abc"')
  })

  it('skips no-transform responses and media types that are already compressed', async () => {
    const image = respond('json', Buffer.from(big), 200, { 'content-type': 'image/png' })
    const noTransform = json(big, 200, { 'cache-control': 'public, no-transform' })
    for (const response of [image, noTransform]) expect((await run('gzip', response)).body).toBe(response.body)

    for (const type of ['text/csv', 'application/problem+json', 'image/svg+xml', 'application/xml; charset=utf-8']) {
      const result = await run('gzip', respond('json', Buffer.from(big), 200, { 'content-type': type }))
      expect(result.headers['content-encoding']).toBe('gzip')
    }
  })

  it('also handles error responses', async () => {
    const result = await compress(testContext(), () => Promise.reject(new HttpError(404, 'NOT_FOUND', 'no')))
    expect(result.status).toBe(404)
    expect(result.headers).toEqual({ vary: 'Accept-Encoding' })
  })
})

describe('compression through the kernel', () => {
  let kernel: Kernel | undefined
  afterEach(async () => {
    await kernel?.stop()
    Route.clear()
  })

  it('sends a body the client can decode, with the right headers', async () => {
    Route.get('/big', () => json({ big }))
    kernel = new Kernel(testConfig(), { handleSignals: false, middlewares: [compression({ threshold: 1024 })] })
    await kernel.start()
    const response = await fetch(`http://127.0.0.1:${kernel.port}/big`, { headers: { 'accept-encoding': 'gzip' } })
    expect(response.headers.get('content-encoding')).toBe('gzip')
    expect(response.headers.get('vary')).toBe('Accept-Encoding')
    expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(await response.json()).toEqual({ big })
  })
})
