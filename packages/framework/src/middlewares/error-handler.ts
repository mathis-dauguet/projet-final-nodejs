import { errorToResponse, HttpError, reportError } from '../core/errors'
import type { Context, Middleware } from '../core/types'

export interface ErrorHandlerOptions {
  /** Appelé pour les erreurs internes (pas les HttpError). stderr par défaut. */
  report?: (error: unknown, ctx: Context) => void
}

const reportToStderr = (error: unknown, ctx: Context): void => reportError(error, `${ctx.method} ${ctx.path}`)

/**
 * Toute erreur devient une réponse au format unique ; en production, message générique.
 * Sans ce middleware, le kernel fait la même conversion.
 */
export const errorHandler = (options: ErrorHandlerOptions = {}): Middleware => {
  const report = options.report ?? reportToStderr
  return async (ctx, next) => {
    try {
      return await next()
    } catch (err) {
      if (!(err instanceof HttpError)) report(err, ctx)
      return errorToResponse(err, ctx.config.env === 'production')
    }
  }
}
