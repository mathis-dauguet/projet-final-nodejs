import type { IncomingMessage } from 'node:http'
import { HttpError } from '../core/errors'
import type { Middleware } from '../core/types'

export interface BodyParserOptions {
  /** En octets. */
  limit: number
}

const tooLarge = (limit: number): HttpError =>
  new HttpError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${limit} bytes`, { limit }, { connection: 'close' })

/** "application/json; charset=utf-8" → "application/json" */
export const mediaType = (header: string | undefined): string =>
  (header ?? '').replace(/;.*$/s, '').trim().toLowerCase()

/** Lit le corps ; au-delà de `limit` octets, arrête de stocker et rejette en 413. */
export const readBody = (req: IncomingMessage, limit: number): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let exceeded = false
    req.on('data', (chunk: Buffer) => {
      if (exceeded) return
      size += chunk.length
      if (size > limit) {
        exceeded = true
        reject(tooLarge(limit))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

const parse = (type: string, raw: Buffer): unknown => {
  if (raw.length === 0) return undefined
  const text = raw.toString('utf8')
  if (type === 'application/json' || type.endsWith('+json')) {
    if (text.trim() === '') return undefined
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON')
    }
  }
  if (type === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(text))
  if (type.startsWith('text/')) return text
  return raw
}

/**
 * Remplit `ctx.body` (unknown : le validateur le typera ensuite).
 * Le multipart est ignoré : le téléversement le lit lui-même, en flux.
 */
export const bodyParser = (options: BodyParserOptions): Middleware => async (ctx, next) => {
  const length = ctx.headers['content-length']
  const hasBody = length !== undefined || ctx.headers['transfer-encoding'] !== undefined
  const type = mediaType(ctx.headers['content-type'])
  if (!hasBody || type === 'multipart/form-data') return next()

  // Taille annoncée trop grande : refus sans rien lire.
  if (Number(length) > options.limit) throw tooLarge(options.limit)
  ctx.body = parse(type, await readBody(ctx.req, options.limit))
  return next()
}
