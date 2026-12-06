import { Readable } from 'node:stream'
import { promisify } from 'node:util'
import { brotliCompress, constants, deflate, gzip } from 'node:zlib'
import { getSerializer } from '../core/response'
import type { Middleware } from '../core/types'
import { mediaType } from './body-parser'
import { addVary, findHeader, settle, withHeader, withoutHeader } from './utils'

export type Encoding = 'br' | 'gzip' | 'deflate'

export interface CompressionOptions {
  /** En octets : en dessous, on ne compresse pas. */
  threshold: number
}

const brotliAsync = promisify(brotliCompress)
const gzipAsync = promisify(gzip)
const deflateAsync = promisify(deflate)

const encoders: Record<Encoding, (input: Buffer) => Promise<Buffer>> = {
  // Qualité 4 au lieu de 11 (défaut) : 11 est trop lent pour chaque requête.
  br: (input) => brotliAsync(input, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }),
  gzip: (input) => gzipAsync(input),
  deflate: (input) => deflateAsync(input),
}

/** Images, vidéos et archives sont déjà compressées : on les exclut. */
const COMPRESSIBLE = /^(text\/|application\/(json|xml|javascript|x-www-form-urlencoded)$|image\/svg\+xml$)|\+(json|xml)$/

/** Ordre de préférence à poids égal. */
const preference: Encoding[] = ['br', 'gzip', 'deflate']

/** Lit Accept-Encoding : poids q (1 par défaut), `*` pour les autres, q=0 = refusé. */
export const negotiateEncoding = (header: string | undefined): Encoding | undefined => {
  const weights = new Map<string, number>()
  for (const part of (header ?? '').split(',')) {
    const [rawName, ...params] = part.split(';')
    const name = String(rawName).trim().toLowerCase()
    if (name === '') continue
    let q = 1
    for (const param of params) {
      const [key, value] = param.split('=')
      if (String(key).trim().toLowerCase() === 'q') q = Number(value)
    }
    weights.set(name, Number.isNaN(q) ? 0 : q)
  }

  let best: Encoding | undefined
  let bestWeight = 0
  for (const encoding of preference) {
    const weight = weights.get(encoding) ?? weights.get('*') ?? 0
    if (weight > bestWeight) {
      best = encoding
      bestWeight = weight
    }
  }
  return best
}

/**
 * Compresse au-dessus du seuil. Ajoute toujours `Vary: Accept-Encoding`.
 * Les flux (fichiers) ne sont pas compressés : taille inconnue.
 */
export const compression = (options: CompressionOptions): Middleware => async (ctx, next) => {
  const response = addVary(await settle(ctx, next), 'Accept-Encoding')
  const { body, status } = response
  if (status === 204 || status === 304 || body === undefined || body instanceof Readable) return response
  if (findHeader(response.headers, 'content-encoding') !== undefined) return response
  // no-transform : le corps ne doit pas être modifié.
  if (/\bno-transform\b/i.test(findHeader(response.headers, 'cache-control') ?? '')) return response
  const type = mediaType(findHeader(response.headers, 'content-type') ?? getSerializer(response.format).contentType)
  if (!COMPRESSIBLE.test(type)) return response

  const encoding = negotiateEncoding(ctx.headers['accept-encoding'])
  if (encoding === undefined) return response

  const raw = Buffer.isBuffer(body) ? body : Buffer.from(getSerializer(response.format).serialize(body))
  if (raw.length < options.threshold) return response

  // Content-Length donnerait l'ancienne taille : Node la recalcule.
  const compressed = await encoders[encoding](raw)
  const encoded = withHeader(withoutHeader({ ...response, body: compressed }, 'content-length'), 'content-encoding', encoding)
  // Mêmes données, autres octets : l'ETag devient faible (W/).
  const etag = findHeader(encoded.headers, 'etag')
  return etag === undefined || etag.startsWith('W/') ? encoded : withHeader(encoded, 'etag', `W/${etag}`)
}
