import { HttpError } from '../core/errors'
import type { ClosableMiddleware, Context, Middleware } from '../core/types'

export interface RateLimitOptions {
  max: number
  /** En millisecondes. */
  windowMs: number
  /** L'IP par défaut. */
  key?: (ctx: Context) => string
}

/** Au-delà, Node ramène le délai d'un setTimeout à 1 ms. */
export const MAX_WINDOW_MS = 2 ** 31 - 1

export interface RateLimiter extends ClosableMiddleware {
  trackedClients(): number
  reset(): void
}

interface Client {
  /** Instants des requêtes dans la fenêtre, du plus ancien au plus récent. */
  hits: number[]
  timer: NodeJS.Timeout | undefined
}

/**
 * Fenêtre glissante. Pas de minuterie globale : une par client, réglée sur
 * l'expiration de sa plus ancienne requête. Fenêtre vide = client oublié.
 */
export const rateLimit = (options: RateLimitOptions): RateLimiter => {
  const { max, windowMs } = options
  if (!Number.isInteger(windowMs) || windowMs < 1 || windowMs > MAX_WINDOW_MS) {
    throw new RangeError(`windowMs must be an integer between 1 and ${MAX_WINDOW_MS}`)
  }
  const keyOf = options.key ?? ((ctx: Context) => ctx.ip)
  const clients = new Map<string, Client>()

  const prune = (client: Client, now: number): void => {
    const limit = now - windowMs
    for (let oldest = client.hits[0]; oldest !== undefined && oldest <= limit; oldest = client.hits[0]) {
      client.hits.shift()
    }
  }

  const schedule = (key: string, client: Client): void => {
    const oldest = client.hits[0]
    if (oldest === undefined) {
      client.timer = undefined
      clients.delete(key)
      return
    }
    client.timer = setTimeout(() => {
      prune(client, Date.now())
      schedule(key, client)
    }, oldest + windowMs - Date.now())
    client.timer.unref()
  }

  const middleware: Middleware = (ctx, next) => {
    const key = keyOf(ctx)
    const now = Date.now()
    const client = clients.get(key) ?? { hits: [], timer: undefined }
    clients.set(key, client)
    prune(client, now)

    const oldest = client.hits[0]
    if (oldest !== undefined && client.hits.length >= max) {
      // Secondes avant que la plus ancienne requête expire (au moins 1).
      const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
      throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Too many requests, retry later', { retryAfter }, {
        'retry-after': String(retryAfter),
      })
    }

    client.hits.push(now)
    if (client.timer === undefined) schedule(key, client)
    return next()
  }

  const reset = (): void => {
    for (const client of clients.values()) clearTimeout(client.timer)
    clients.clear()
  }

  // close() : appelé par le kernel à l'arrêt.
  return Object.assign(middleware, { trackedClients: () => clients.size, reset, close: reset })
}
