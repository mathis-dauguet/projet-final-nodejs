import { json, type Handler } from 'framework'
import { requestMetrics } from '../metrics'

export const health: Handler = () => json({ status: 'ok' })

export const metricsReport: Handler = () => json(requestMetrics.snapshot())
