import { authenticate, multipart, Route } from 'framework'
import { config } from '../config'
import { login, register, showProfile, updateAvatar, updateProfile } from '../controllers/accounts'

// Fonctionnalité 1 : comptes utilisateurs et authentification (§ 3.1).
// Pas de route de déconnexion : le client abandonne son jeton, l'expiration fait le reste.

Route.group({ prefix: '/auth', name: 'auth.' }, () => {
  Route.post('/register', register).name('register')
  Route.post('/login', login).name('login')
})

// Réservé aux personnes connectées : 401 sans jeton valide.
Route.group({ prefix: '/me', middlewares: [authenticate(config.jwt)], name: 'me.' }, () => {
  Route.get('/', showProfile).name('show')
  Route.patch('/', updateProfile).name('update')
  // multipart après authenticate : le corps n'est lu que pour une personne connectée.
  Route.put('/avatar', updateAvatar).middleware(multipart(config.upload)).name('avatar')
})
