import { HttpError, type Handler } from 'framework'

/**
 * Fonctionnalité 1 (comptes) : squelette. Les routes existent déjà, avec leurs noms et leurs
 * middlewares ; chaque contrôleur répond 501 en attendant que ses décisions soient prises.
 */
const notImplemented: Handler = () => {
  throw new HttpError(501, 'NOT_IMPLEMENTED', 'Not implemented yet')
}

/** POST /auth/register : inscription. */
export const register: Handler = notImplemented

/** POST /auth/login : connexion, échange courriel et mot de passe contre un jeton. */
export const login: Handler = notImplemented

/** GET /me : profil du compte associé au jeton. */
export const showProfile: Handler = notImplemented

/** PATCH /me : changement du nom affiché. */
export const updateProfile: Handler = notImplemented

/** PUT /me/avatar : téléversement de l'avatar. */
export const updateAvatar: Handler = notImplemented
