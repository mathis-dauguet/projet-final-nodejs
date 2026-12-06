import type { Context, Middleware } from '../core/types'
import { statusOf } from './utils'

/** Jamais le corps de la requête : il peut contenir un mot de passe. */
export interface LogEntry {
  time: string
  method: string
  /** Sans la chaîne de requête : elle peut contenir un jeton. */
  url: string
  status: number
  durationMs: number
  ip: string
  userAgent: string
  /** Nom de la route, sinon "version chemin" ; null si aucune route. */
  route: string | null
}

export interface LoggerOptions {
  enabled?: boolean
  /** stdout en JSON par défaut. */
  write?: (entry: LogEntry) => void
}

const writeJson = (entry: LogEntry): void => {
  process.stdout.write(`${JSON.stringify(entry)}\n`)
}

const routeName = (ctx: Context): string | null => {
  if (ctx.route === undefined) return null
  return ctx.route.name ?? `${ctx.route.version} ${ctx.route.path}`
}

/** Une ligne par requête, même en erreur. */
export const logger = (options: LoggerOptions = {}): Middleware => {
  if (options.enabled === false) return (_ctx, next) => next()
  const write = options.write ?? writeJson

  return async (ctx, next) => {
    const start = performance.now()
    let status = 500
    try {
      const response = await next()
      status = response.status
      return response
    } catch (err) {
      status = statusOf(err)
      throw err
    } finally {
      write({
        time: new Date().toISOString(),
        method: ctx.method,
        url: ctx.path,
        status,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        ip: ctx.ip,
        userAgent: ctx.headers['user-agent'] ?? '',
        route: routeName(ctx),
      })
    }
  }
}
