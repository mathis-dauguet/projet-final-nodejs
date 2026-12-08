import { HttpError } from '../core/errors'
import type { Context, Middleware } from '../core/types'
import { v } from '../validation/index'
import { type AuthUser, invalidToken, type JwtOptions, unauthenticated, verifyToken } from './jwt'

export interface AuthenticateOptions {
  /** Sans jeton, la requête continue en anonyme. Un jeton invalide reste refusé (401). */
  optional?: boolean
}

/** Clé de ctx.state où l'utilisateur authentifié est rangé. */
const STATE_KEY = 'user'

/** Schéma « Bearer <jeton> » ; le nom du schéma est insensible à la casse (RFC 7235). */
const BEARER = /^Bearer +(\S+)$/i

const authUserSchema = v.object({ id: v.number().int().positive(), role: v.string() })

/**
 * Lit le jeton de l'en-tête Authorization, le vérifie et range l'utilisateur dans ctx.state.
 * 401 si le jeton est absent (sauf en mode facultatif), expiré ou invalide.
 */
export const authenticate = (jwt: JwtOptions, options: AuthenticateOptions = {}): Middleware => {
  const optional = options.optional ?? false
  return (ctx, next) => {
    const header = ctx.headers.authorization
    if (header === undefined) {
      if (optional) return next()
      throw unauthenticated()
    }
    const match = BEARER.exec(header)
    if (match?.[1] === undefined) throw invalidToken()
    ctx.state[STATE_KEY] = verifyToken(match[1], jwt)
    return next()
  }
}

/** Utilisateur authentifié, ou undefined si la requête est anonyme (authentification facultative). */
export const findCurrentUser = (ctx: Context): AuthUser | undefined => {
  const result = authUserSchema.check(ctx.state[STATE_KEY], STATE_KEY)
  return result.ok ? result.value : undefined
}

/** Utilisateur authentifié ; 401 s'il n'y en a pas (route sans authenticate, ou requête anonyme). */
export const currentUser = (ctx: Context): AuthUser => {
  const user = findCurrentUser(ctx)
  if (user === undefined) throw unauthenticated()
  return user
}

/**
 * Laisse passer les seuls rôles listés : 403 si le rôle ne suffit pas, 401 s'il n'y a pas
 * d'utilisateur. Se place après authenticate. Le framework ne connaît aucun rôle : c'est
 * l'application qui les nomme.
 */
export const requireRole = (...roles: [string, ...string[]]): Middleware => {
  return (ctx, next) => {
    if (!roles.includes(currentUser(ctx).role)) throw new HttpError(403, 'FORBIDDEN', 'Insufficient role')
    return next()
  }
}
