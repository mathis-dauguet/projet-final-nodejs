import jwt from 'jsonwebtoken'
import { HttpError } from '../core/errors'
import type { Config } from '../core/types'
import { v } from '../validation/index'

/** Utilisateur authentifié, tel que le jeton le décrit. */
export interface AuthUser {
  id: number
  role: string
}

/** Secret et durée de vie du jeton, en secondes (la section jwt de la configuration). */
export type JwtOptions = Config['jwt']

/**
 * Algorithme imposé à la signature comme à la vérification. Sans cette liste,
 * un jeton forgé pourrait annoncer « alg: none » (aucune signature) ou un autre
 * algorithme que celui prévu.
 */
const ALGORITHM = 'HS256'

/** En-tête standard (RFC 6750) qui accompagne une réponse 401. */
const challenge = (invalid: boolean): Record<string, string> => ({
  'www-authenticate': invalid ? 'Bearer error="invalid_token"' : 'Bearer',
})

/** 401 : jeton absent. */
export const unauthenticated = (): HttpError =>
  new HttpError(401, 'UNAUTHENTICATED', 'Authentication required', null, challenge(false))

/** 401 : jeton présent mais refusé (signature, format, contenu). */
export const invalidToken = (): HttpError =>
  new HttpError(401, 'TOKEN_INVALID', 'Invalid token', null, challenge(true))

const expiredToken = (): HttpError => new HttpError(401, 'TOKEN_EXPIRED', 'Token has expired', null, challenge(true))

/**
 * Contenu attendu une fois la signature vérifiée. `sub` est une chaîne, comme
 * le prévoit la norme JWT : un entier positif écrit en décimal, rien d'autre.
 */
const claimsSchema = v.object({
  sub: v.string().regex(/^[1-9][0-9]{0,14}$/),
  role: v.string().min(1),
})

/** Signe un jeton contenant l'identifiant (sub) et le rôle, valable options.expiresIn secondes. */
export const signToken = (user: AuthUser, options: JwtOptions): string =>
  jwt.sign({ role: user.role }, options.secret, {
    algorithm: ALGORITHM,
    expiresIn: options.expiresIn,
    subject: String(user.id),
  })

/**
 * Vérifie la signature, l'algorithme et l'expiration, puis le contenu.
 * Lève une 401 (TOKEN_EXPIRED ou TOKEN_INVALID) au lieu de renvoyer un jeton douteux.
 */
export const verifyToken = (token: string, options: JwtOptions): AuthUser => {
  let payload: unknown
  try {
    payload = jwt.verify(token, options.secret, { algorithms: [ALGORITHM] })
  } catch (error) {
    // jwt.verify ne lève que pour un jeton refusé : expiré, ou invalide pour toute autre raison.
    throw error instanceof jwt.TokenExpiredError ? expiredToken() : invalidToken()
  }
  const claims = claimsSchema.check(payload, '')
  if (!claims.ok) throw invalidToken()
  return { id: Number(claims.value.sub), role: claims.value.role }
}
