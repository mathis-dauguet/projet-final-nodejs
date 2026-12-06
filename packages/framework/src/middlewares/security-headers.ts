import type { Middleware } from '../core/types'
import { findHeader, settle, withHeader } from './utils'

/** Sur toutes les réponses, erreurs comprises ; un en-tête déjà fixé est gardé. */
export const securityHeaders = (headers: Record<string, string>): Middleware => async (ctx, next) => {
  let response = await settle(ctx, next)
  for (const [name, value] of Object.entries(headers)) {
    if (findHeader(response.headers, name) === undefined) response = withHeader(response, name, value)
  }
  return response
}
