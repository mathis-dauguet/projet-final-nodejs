import { bodyParser, compression, cors, errorHandler, Kernel, logger, rateLimit, securityHeaders } from 'framework'
import { config } from './config'
import { db } from './database'
import { requestMetrics } from './metrics'

export const kernel = new Kernel(config, {
  database: db,
  middlewares: [
    requestMetrics,
    logger(config.logging),
    securityHeaders(config.securityHeaders),
    cors(config.cors),
    compression(config.compression),
    errorHandler(),
    rateLimit(config.rateLimit),
    bodyParser({ limit: config.bodyLimit }),
  ],
})
