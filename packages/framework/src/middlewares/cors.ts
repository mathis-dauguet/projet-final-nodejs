import { HttpError } from '../core/errors'
import type { HttpResponse, Middleware } from '../core/types'
import { addVary, settle, withHeader } from './utils'

export interface CorsOptions {
  enabled: boolean
  /** "*" autorise toutes les origines. */
  origins: string[]
  methods?: string[]
  allowedHeaders?: string[]
  /** En-têtes de réponse lisibles par le JavaScript du navigateur. */
  exposedHeaders?: string[]
  /** Cache du preflight, en secondes. */
  maxAge?: number
}

/** Même hôte que l'API ? (le navigateur envoie Origin même en same-origin sur un POST) */
const isSameHost = (origin: string, host: string | undefined): boolean => {
  if (host === undefined) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false // Origin: null, ou valeur mal formée
  }
}

/** Origine refusée : 403. Preflight autorisé : 204, sans appeler le contrôleur. */
export const cors = (options: CorsOptions): Middleware => {
  if (!options.enabled) return (_ctx, next) => next()
  const allowAll = options.origins.includes('*')
  const methods = (options.methods ?? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).join(', ')
  const allowedHeaders = (options.allowedHeaders ?? ['Content-Type', 'Authorization']).join(', ')
  const exposedHeaders = (options.exposedHeaders ?? ['Retry-After']).join(', ')
  const maxAge = String(options.maxAge ?? 600)

  return async (ctx, next) => {
    const origin = ctx.headers.origin
    // Pas cross-origin (curl, même hôte). Vary quand même, pour qu'un cache ne
    // resserve pas cette réponse, sans en-têtes CORS, à une autre origine.
    if (origin === undefined || isSameHost(origin, ctx.headers.host)) return addVary(await settle(ctx, next), 'Origin')
    if (!allowAll && !options.origins.includes(origin)) {
      throw new HttpError(403, 'CORS_ORIGIN_DENIED', `Origin ${origin} is not allowed`, null, { vary: 'Origin' })
    }

    const preflight = ctx.method === 'OPTIONS' && ctx.headers['access-control-request-method'] !== undefined
    const response: HttpResponse = preflight
      ? {
          status: 204,
          headers: {
            'access-control-allow-methods': methods,
            'access-control-allow-headers': allowedHeaders,
            'access-control-max-age': maxAge,
          },
          body: undefined,
          format: 'json',
        }
      : withHeader(await settle(ctx, next), 'access-control-expose-headers', exposedHeaders)

    return addVary(withHeader(response, 'access-control-allow-origin', origin), 'Origin')
  }
}
