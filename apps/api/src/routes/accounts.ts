import { authenticate, multipart, rateLimit, requireRole, Route, type Context } from 'framework'
import { config } from '../config'
import { listAccounts, login, register, showProfile, updateAvatar, updateProfile } from '../controllers/accounts'
import { normalizeEmail } from '../users'

// Fonctionnalité 1 : comptes utilisateurs et authentification (§ 3.1).
// Pas de route de déconnexion : le client abandonne son jeton, l'expiration fait le reste.

/** Courriel du corps de la requête (déjà lu par bodyParser), pour compter les essais par compte. */
const emailOf = ({ body }: Context): string =>
  typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
    ? normalizeEmail(body.email)
    : ''

/**
 * Contre les essais de mots de passe en boucle : 3 tentatives par compte et par adresse IP sur
 * 10 minutes, puis 429 avec Retry-After. Compter par IP seule bloquerait toute une salle
 * derrière la même IP ; par compte seul, n'importe qui pourrait bloquer le compte d'un autre.
 */
const loginLimit = rateLimit({ max: 3, windowMs: 10 * 60 * 1000, key: (ctx) => `${ctx.ip}|${emailOf(ctx)}` })

Route.group({ prefix: '/auth', name: 'auth.' }, () => {
  Route.post('/register', register).name('register')
  Route.post('/login', login).middleware(loginLimit).name('login')
})

// Réservé aux personnes connectées : 401 sans jeton valide.
Route.group({ prefix: '/me', middlewares: [authenticate(config.jwt)], name: 'me.' }, () => {
  Route.get('/', showProfile).name('show')
  Route.patch('/', updateProfile).name('update')
  // multipart après authenticate : le corps n'est lu que pour une personne connectée.
  Route.put('/avatar', updateAvatar).middleware(multipart(config.upload)).name('avatar')
})

// Réservé aux admins : 401 sans jeton, 403 avec un jeton valide mais le rôle « user ».
Route.group({ prefix: '/admin', middlewares: [authenticate(config.jwt), requireRole('admin')], name: 'admin.' }, () => {
  Route.get('/users', listAccounts).name('users.index')
})
