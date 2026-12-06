import type { Middleware } from '../core/types'
import { findHeader, statusOf } from './utils'

export interface RouteMetrics {
  count: number
  avgMs: number
  maxMs: number
}

export interface MetricsSnapshot {
  startedAt: string
  uptimeSeconds: number
  requests: number
  inFlight: number
  /** Ex. { "200": 12, "429": 3 } */
  byStatus: Record<string, number>
  /** Réponses avec Content-Encoding. */
  compressed: number
  durationMs: { avg: number; max: number }
  /** Clé : nom de la route, sinon "version chemin". */
  routes: Record<string, RouteMetrics>
}

export interface Metrics extends Middleware {
  snapshot(): MetricsSnapshot
  reset(): void
}

interface Totals {
  startedAt: number
  requests: number
  inFlight: number
  byStatus: Map<number, number>
  compressed: number
  totalMs: number
  maxMs: number
  routes: Map<string, { count: number; totalMs: number; maxMs: number }>
}

const round = (value: number): number => Math.round(value * 100) / 100

const emptyTotals = (): Totals => ({
  startedAt: Date.now(),
  requests: 0,
  inFlight: 0,
  byStatus: new Map(),
  compressed: 0,
  totalMs: 0,
  maxMs: 0,
  routes: new Map(),
})

/** À enregistrer en premier, pour mesurer toute la chaîne. */
export const metrics = (): Metrics => {
  let totals = emptyTotals()

  const middleware: Middleware = async (ctx, next) => {
    const start = performance.now()
    let status = 500
    totals.inFlight += 1
    try {
      const response = await next()
      status = response.status
      if (findHeader(response.headers, 'content-encoding') !== undefined) totals.compressed += 1
      return response
    } catch (err) {
      status = statusOf(err)
      throw err
    } finally {
      const elapsed = performance.now() - start
      totals.inFlight -= 1
      totals.requests += 1
      totals.totalMs += elapsed
      totals.maxMs = Math.max(totals.maxMs, elapsed)
      totals.byStatus.set(status, (totals.byStatus.get(status) ?? 0) + 1)
      if (ctx.route !== undefined) {
        const key = ctx.route.name ?? `${ctx.route.version} ${ctx.route.path}`
        const route = totals.routes.get(key) ?? { count: 0, totalMs: 0, maxMs: 0 }
        route.count += 1
        route.totalMs += elapsed
        route.maxMs = Math.max(route.maxMs, elapsed)
        totals.routes.set(key, route)
      }
    }
  }

  const snapshot = (): MetricsSnapshot => ({
    startedAt: new Date(totals.startedAt).toISOString(),
    uptimeSeconds: Math.round((Date.now() - totals.startedAt) / 1000),
    requests: totals.requests,
    inFlight: totals.inFlight,
    byStatus: Object.fromEntries([...totals.byStatus].map(([status, count]) => [String(status), count])),
    compressed: totals.compressed,
    durationMs: {
      avg: totals.requests === 0 ? 0 : round(totals.totalMs / totals.requests),
      max: round(totals.maxMs),
    },
    routes: Object.fromEntries(
      [...totals.routes].map(([key, route]) => [
        key,
        { count: route.count, avgMs: round(route.totalMs / route.count), maxMs: round(route.maxMs) },
      ]),
    ),
  })

  return Object.assign(middleware, {
    snapshot,
    reset: () => {
      totals = emptyTotals()
    },
  })
}
